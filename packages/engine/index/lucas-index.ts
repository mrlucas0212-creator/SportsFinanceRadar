export type IndexParams = {
  /** Điểm trung bình của giải và độ bất định của đội chưa biết gì. */
  mean: number;
  initial_sd: number;
  min_sd: number;
  /** Độ bất định tăng theo thời gian không thi đấu: sd² += drift_per_day² × số ngày. */
  drift_per_day: number;
  /** Lợi thế sân nhà, tính bằng điểm Index. */
  home_advantage: number;
  /** Cộng vào điểm khởi đầu của đội mới lên hạng (so với trung bình các đội vừa rời giải). Không khai thì là 0. */
  promoted_offset?: number;
};

export type TeamRating = { team_id: number; rating: number; sd: number; as_of: string };

export type RatedMatch = {
  match_id: number;
  kickoff_at: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number;
  away_score: number;
  neutral: boolean;
};

/** Một lần cập nhật kèm lý do, đủ để viết "+12 vì thắng 2–0 khi chỉ được dự kiến 40%". */
export type RatingChange = {
  team_id: number;
  match_id: number;
  rating: number;
  sd: number;
  delta: number;
  cause: { opponent_id: number; expected: number; actual: number; goal_diff: number; at_home: boolean };
};

const Q = Math.LN10 / 400;
const DAY = 86_400_000;

function time(iso: string): number {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`Thời điểm không hợp lệ: ${iso}`);
  return t;
}

function assertParams(p: IndexParams): void {
  const ok = Object.values(p).every(Number.isFinite) && p.min_sd > 0 && p.initial_sd >= p.min_sd && p.drift_per_day >= 0;
  if (!ok) throw new Error("Tham số Index không hợp lệ");
}

/** Điểm kỳ vọng (thắng 1, hoà 0,5) của đội có lợi thế `gap` điểm, giảm về 0,5 khi `sd` của đối thủ lớn. */
const damping = (sd: number) => 1 / Math.sqrt(1 + (3 * Q * Q * sd * sd) / (Math.PI * Math.PI));
const expectedScore = (gap: number, g: number) => 1 / (1 + 10 ** ((-g * gap) / 400));

/** Thắng đậm có giá trị hơn nhưng tăng chậm dần; đội mạnh thắng đậm đội yếu được giảm bớt để Index không tự phồng. */
function marginWeight(goalDiff: number, winnerGap: number): number {
  const margin = Math.log2(Math.max(Math.abs(goalDiff), 1) + 1);
  return goalDiff === 0 ? 1 : margin * (2.2 / (2.2 + 0.001 * Math.max(winnerGap, 0)));
}

/**
 * Cập nhật Radar Index qua một chuỗi trận: Elo có độ bất định (theo công thức Glicko), hiệu số bàn và sân nhà.
 * Tham số do nơi gọi đưa vào. Đội chưa có điểm bắt đầu ở `mean` với `initial_sd`.
 */
export function updateRatings(
  initial: TeamRating[],
  matches: RatedMatch[],
  params: IndexParams,
): { ratings: TeamRating[]; changes: RatingChange[] } {
  assertParams(params);
  const table = new Map(initial.map((r) => [r.team_id, { ...r }]));
  if (table.size !== initial.length) throw new Error("Danh sách điểm ban đầu có đội bị lặp");
  if (new Set(matches.map((m) => m.match_id)).size !== matches.length) throw new Error("Có trận bị lặp");
  const ordered = [...matches].sort((a, b) => time(a.kickoff_at) - time(b.kickoff_at) || a.match_id - b.match_id);
  const changes: RatingChange[] = [];

  const at = (team_id: number, iso: string): TeamRating => {
    const r = table.get(team_id);
    if (!r) return { team_id, rating: params.mean, sd: params.initial_sd, as_of: iso };
    const days = (time(iso) - time(r.as_of)) / DAY;
    if (days < 0) throw new Error(`Trận diễn ra trước thời điểm của điểm hiện có (đội ${team_id})`);
    const sd = Math.min(Math.sqrt(r.sd ** 2 + params.drift_per_day ** 2 * days), Math.max(params.initial_sd, r.sd));
    return { ...r, sd, as_of: iso };
  };

  for (const m of ordered) {
    if (m.home_team_id === m.away_team_id) throw new Error(`Trận ${m.match_id} có hai đội trùng nhau`);
    const home = at(m.home_team_id, m.kickoff_at);
    const away = at(m.away_team_id, m.kickoff_at);
    const gap = home.rating - away.rating + (m.neutral ? 0 : params.home_advantage);
    const goalDiff = m.home_score - m.away_score;
    const weight = marginWeight(goalDiff, goalDiff > 0 ? gap : -gap);

    const step = (me: TeamRating, opponent: TeamRating, myGap: number, myDiff: number, at_home: boolean) => {
      const g = damping(opponent.sd);
      const expected = expectedScore(myGap, g);
      const actual = myDiff > 0 ? 1 : myDiff === 0 ? 0.5 : 0;
      const precision = 1 / me.sd ** 2 + Q * Q * g * g * expected * (1 - expected);
      const delta = ((Q * g) / precision) * weight * (actual - expected);
      const next = { ...me, rating: me.rating + delta, sd: Math.max(Math.sqrt(1 / precision), params.min_sd) };
      changes.push({
        team_id: me.team_id, match_id: m.match_id, rating: next.rating, sd: next.sd, delta,
        cause: { opponent_id: opponent.team_id, expected, actual, goal_diff: myDiff, at_home },
      });
      return next;
    };
    const nextHome = step(home, away, gap, goalDiff, !m.neutral);
    const nextAway = step(away, home, -gap, -goalDiff, false);
    table.set(home.team_id, nextHome);
    table.set(away.team_id, nextAway);
  }
  return { ratings: [...table.values()], changes };
}

/**
 * Điểm khởi đầu cho đội mới lên hạng: trung bình của các đội vừa xuống hạng cộng `promoted_offset`, với độ bất định tối đa.
 * Đội mới thường yếu hơn trung bình giải, nên không cho bắt đầu ở `mean`.
 */
export function promotedRatings(promoted: number[], relegated: TeamRating[], as_of: string, params: IndexParams): TeamRating[] {
  assertParams(params);
  if (relegated.length === 0) throw new Error("Cần điểm của các đội vừa xuống hạng");
  const rating = relegated.reduce((sum, r) => sum + r.rating, 0) / relegated.length + (params.promoted_offset ?? 0);
  return promoted.map((team_id) => ({ team_id, rating, sd: params.initial_sd, as_of }));
}

export type GoalParams = { base_home: number; base_away: number; per_point: number };

/** Đổi chênh lệch Index thành số bàn thắng kỳ vọng, đầu vào của mô hình tỉ số. `base_home` đã gồm lợi thế sân nhà. */
export function expectedGoals(home: number, away: number, neutral: boolean, p: GoalParams): { home_goals: number; away_goals: number } {
  const tilt = Math.exp(p.per_point * (home - away));
  const even = Math.sqrt(p.base_home * p.base_away);
  return { home_goals: (neutral ? even : p.base_home) * tilt, away_goals: (neutral ? even : p.base_away) / tilt };
}
