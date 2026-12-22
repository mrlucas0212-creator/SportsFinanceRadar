import { scoreModel, scoreSampler } from "../core/poisson.ts";
import { createRng } from "../core/rng.ts";
import { rankTeams, type LeagueRules, type PlayedMatch } from "../rules/league.ts";

export type Fixture = { home_team_id: number; away_team_id: number; home_goals: number; away_goals: number };

export type SeasonInput = {
  team_ids: number[];
  played: PlayedMatch[];
  /** Trận còn lại kèm số bàn thắng kỳ vọng. Kết quả người dùng tự đặt thì đưa vào `played`. */
  fixtures: Fixture[];
  rules: LeagueRules;
  rho: number;
  /**
   * Độ bất định của sức mạnh từng đội (điểm Index). Mỗi lần mô phỏng rút một sức mạnh cho mỗi đội rồi giữ suốt mùa,
   * vì nếu ta đánh giá sai một đội thì sai ở mọi trận của đội đó. Bỏ trống thì xác suất sẽ quá tự tin.
   */
  uncertainty?: { sd: Record<number, number>; per_point: number };
  seed: number;
  iterations: number;
};

export type SeasonForecast = {
  team_id: number;
  /** ranks[0] = xác suất về nhất. */
  ranks: number[];
  /** Xác suất theo từng suất trong luật giải: vô địch, dự cúp châu lục, xuống hạng… */
  slots: Record<string, number>;
  mean_points: number;
}[];

/** Số điểm của đội đứng ở một thứ hạng khi mùa kết thúc, qua mọi lần mô phỏng: trung bình và ba mốc phân vị. */
export type RankPoints = { rank: number; mean: number; p10: number; p50: number; p90: number };

export type MatchOutcome = "home" | "draw" | "away";
/**
 * Một trận sắp đá nhìn qua mô phỏng: trong những lần trận kết thúc với kết quả X, hai đội về đích ở đâu.
 * `n` = số lần mô phỏng có kết quả đó; `home`, `away` = xác suất từng suất của đội chủ nhà, đội khách trong những lần đó.
 * `n` bằng 0 thì hai bảng xác suất rỗng.
 */
export type MatchStakes = { fixture: number; outcomes: Record<MatchOutcome, { n: number; home: Record<string, number>; away: Record<string, number> }> };

const GAP_STEP = 10; // điểm Index; đủ mịn vì 10 điểm chỉ đổi số bàn kỳ vọng khoảng 2%

function normal(random: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

/** Mô phỏng phần còn lại của mùa. Đội bằng nhau ở mọi tiêu chí thì bốc thăm bằng chính bộ sinh số có hạt giống. */
export function simulateSeason(input: SeasonInput): SeasonForecast {
  return simulateSeasonStakes(input, []).forecast;
}

/**
 * Như `simulateSeason`, và đếm riêng theo kết quả của các trận trong `watch` (chỉ số trong `fixtures`).
 * Việc đếm không rút thêm số ngẫu nhiên, nên dự báo cả mùa giống hệt khi không theo dõi trận nào.
 */
export function simulateSeasonStakes(input: SeasonInput, watch: number[]): { forecast: SeasonForecast; stakes: MatchStakes[]; rank_points: RankPoints[] } {
  const { team_ids, played, fixtures, rules, rho, uncertainty, seed, iterations } = input;
  if (watch.some((k) => !Number.isInteger(k) || k < 0 || k >= fixtures.length)) throw new Error("Trận cần theo dõi không có trong lịch còn lại");
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error("Số lần mô phỏng phải là số nguyên dương");
  if (new Set(team_ids).size !== team_ids.length) throw new Error("Danh sách đội bị lặp");
  if (rules.slots.some((s) => s.to_rank > team_ids.length)) throw new Error("Suất trong luật giải vượt quá số đội");

  const random = createRng(seed);
  const sds = team_ids.map((id) => uncertainty?.sd[id] ?? 0);
  if (sds.some((sd) => !(sd >= 0)) || (uncertainty && team_ids.some((id) => uncertainty.sd[id] === undefined))) {
    throw new Error("Cần độ bất định không âm cho mọi đội");
  }
  const cache = fixtures.map(() => new Map<number, ReturnType<typeof scoreSampler>>());
  const samplerAt = (k: number, gap: number) => {
    const bucket = Math.round(gap / GAP_STEP);
    const known = cache[k]!.get(bucket);
    if (known) return known;
    const f = fixtures[k]!;
    const tilt = Math.exp((uncertainty?.per_point ?? 0) * bucket * GAP_STEP);
    // Trần 8 bàn là giới hạn của mô hình tỉ số; chỉ chạm tới ở các lần rút rất hiếm.
    const goals = (x: number) => (uncertainty ? Math.min(x, 8) : x);
    const made = scoreSampler(scoreModel(goals(f.home_goals * tilt), goals(f.away_goals / tilt), rho));
    cache[k]!.set(bucket, made);
    return made;
  };
  const shift = new Map<number, number>(team_ids.map((id) => [id, 0]));
  const counts = new Map(team_ids.map((id) => [id, { ranks: new Array<number>(team_ids.length).fill(0), points: 0 }]));
  const season: PlayedMatch[] = [
    ...played,
    ...fixtures.map(({ home_team_id, away_team_id }) => ({ home_team_id, away_team_id, home_score: 0, away_score: 0 })),
  ];

  const OUTCOMES: MatchOutcome[] = ["home", "draw", "away"];
  const tally = watch.map(() => OUTCOMES.map(() => ({ n: 0, home: rules.slots.map(() => 0), away: rules.slots.map(() => 0) })));
  const rankOf = new Map<number, number>();
  // Đếm số điểm ở từng thứ hạng: hist[hạng][điểm]. Một đội không thể có quá 3 điểm mỗi trận của mùa.
  const hist = team_ids.map(() => new Array<number>(3 * season.length + 1).fill(0));

  for (let n = 0; n < iterations; n++) {
    if (uncertainty) team_ids.forEach((id, i) => shift.set(id, sds[i]! * normal(random)));
    fixtures.forEach((f, k) => {
      const match = season[played.length + k]!;
      const gap = (shift.get(f.home_team_id) ?? 0) - (shift.get(f.away_team_id) ?? 0);
      [match.home_score, match.away_score] = samplerAt(k, gap)(random);
    });
    let rank = 0;
    for (const group of rankTeams(team_ids, season, rules)) {
      for (let k = group.length - 1; k > 0; k--) {
        const j = Math.floor(random() * (k + 1));
        [group[k], group[j]] = [group[j]!, group[k]!];
      }
      for (const row of group) {
        const c = counts.get(row.team_id)!;
        rankOf.set(row.team_id, rank + 1);
        hist[rank]![row.points]! += 1;
        c.ranks[rank++]! += 1;
        c.points += row.points;
      }
    }
    watch.forEach((k, w) => {
      const m = season[played.length + k]!;
      const t = tally[w]![m.home_score > m.away_score ? 0 : m.home_score === m.away_score ? 1 : 2]!;
      t.n += 1;
      const home = rankOf.get(m.home_team_id)!;
      const away = rankOf.get(m.away_team_id)!;
      rules.slots.forEach((s, i) => {
        if (home >= s.from_rank && home <= s.to_rank) t.home[i]! += 1;
        if (away >= s.from_rank && away <= s.to_rank) t.away[i]! += 1;
      });
    });
  }

  const share = (hits: number[], n: number) => {
    const out: Record<string, number> = {};
    if (n > 0) rules.slots.forEach((s, i) => (out[s.label_key] = (out[s.label_key] ?? 0) + hits[i]! / n));
    return out;
  };
  const stakes: MatchStakes[] = watch.map((fixture, w) => ({
    fixture,
    outcomes: Object.fromEntries(OUTCOMES.map((o, i) => [o, { n: tally[w]![i]!.n, home: share(tally[w]![i]!.home, tally[w]![i]!.n), away: share(tally[w]![i]!.away, tally[w]![i]!.n) }])) as MatchStakes["outcomes"],
  }));

  const forecast = team_ids.map((team_id) => {
    const c = counts.get(team_id)!;
    const ranks = c.ranks.map((x) => x / iterations);
    const slots: Record<string, number> = {};
    for (const s of rules.slots) {
      const hits = c.ranks.slice(s.from_rank - 1, s.to_rank).reduce((a, b) => a + b, 0);
      slots[s.label_key] = (slots[s.label_key] ?? 0) + hits / iterations;
    }
    return { team_id, ranks, slots, mean_points: c.points / iterations };
  });
  const quantile = (h: number[], q: number) => {
    let seen = 0;
    for (let points = 0; points < h.length; points++) {
      seen += h[points]!;
      if (seen >= q * iterations) return points;
    }
    return h.length - 1;
  };
  const rank_points = hist.map((h, k) => ({
    rank: k + 1, mean: h.reduce((sum, n, points) => sum + n * points, 0) / iterations, p10: quantile(h, 0.1), p50: quantile(h, 0.5), p90: quantile(h, 0.9),
  }));
  return { forecast, stakes, rank_points };
}
