export type ScorerRow = { slug: string; name: string; team_id: number; played: number; goals: number; penalties: number | null; recorded_at: string };
export type ScorerLine = ScorerRow & {
  rank: number;
  /** Bàn không tính phạt đền; null khi nguồn không cho số phạt đền. */
  open_play: number | null;
  per_match: number | null;
  /** Phần bàn thắng của đội do cầu thủ này ghi, 0–1. null khi đội đổi giữa mùa nên không quy về một đội được, hoặc đội chưa ghi bàn. */
  team_share: number | null;
};

/**
 * Xếp danh sách ghi bàn và thêm ba số dẫn xuất. Cùng số bàn thì đồng hạng, ai ít phạt đền hơn đứng trước, rồi ai đá ít trận hơn.
 * `teamGoals`: số bàn của từng đội trong các trận đã xong. Bàn của cầu thủ nhiều hơn bàn của đội (vừa chuyển đội) thì không tính tỉ trọng.
 */
export function rankScorers(rows: ScorerRow[], teamGoals: Map<number, number>, limit = Infinity): ScorerLine[] {
  const sorted = rows.filter((r) => r.goals > 0).sort((a, b) => b.goals - a.goals || (a.penalties ?? 0) - (b.penalties ?? 0) || a.played - b.played || a.name.localeCompare(b.name));
  let rank = 0;
  return sorted.slice(0, limit).map((r, i) => {
    if (i === 0 || r.goals !== sorted[i - 1]!.goals) rank = i + 1;
    const team = teamGoals.get(r.team_id) ?? 0;
    return {
      ...r, rank,
      open_play: r.penalties === null || r.penalties > r.goals ? null : r.goals - r.penalties,
      per_match: r.played > 0 ? r.goals / r.played : null,
      team_share: team > 0 && r.goals <= team ? r.goals / team : null,
    };
  });
}

/** Số bàn mỗi đội đã ghi trong các trận đã xong. */
export function goalsByTeam(matches: { status: string; home_team_id: number; away_team_id: number; home_score: number | null; away_score: number | null }[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const m of matches) {
    if (m.status !== "finished" || m.home_score === null || m.away_score === null) continue;
    out.set(m.home_team_id, (out.get(m.home_team_id) ?? 0) + m.home_score);
    out.set(m.away_team_id, (out.get(m.away_team_id) ?? 0) + m.away_score);
  }
  return out;
}

export type PastSeason = { slug: string; played: number; goals: number };

/** Gộp số mùa trước theo cầu thủ: người đổi giải giữa mùa có hai dòng thì cộng lại. */
export function pastBySlug(rows: PastSeason[]): Map<string, { played: number; goals: number }> {
  const out = new Map<string, { played: number; goals: number }>();
  for (const r of rows) {
    const old = out.get(r.slug) ?? { played: 0, goals: 0 };
    out.set(r.slug, { played: old.played + r.played, goals: old.goals + r.goals });
  }
  return out;
}

export type GoalPoint = { date: string; played: number; goals: number };

/**
 * Đường bàn thắng tích luỹ của một cầu thủ, dựng từ các lần chụp của bảng chỉ-thêm: mỗi ngày giữ lần chụp cuối, bỏ ngày không đổi gì.
 * Nguồn không cho bàn theo từng trận nên đường này chỉ có từ ngày bắt đầu chụp. `ready`: đủ dày để vẽ (từ bốn mốc trở lên).
 */
export function goalTimeline(snapshots: { recorded_at: string; played: number; goals: number }[]): { points: GoalPoint[]; ready: boolean } {
  const byDay = new Map<string, GoalPoint>();
  for (const s of [...snapshots].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))) byDay.set(s.recorded_at.slice(0, 10), { date: s.recorded_at.slice(0, 10), played: s.played, goals: s.goals });
  const points: GoalPoint[] = [];
  for (const p of byDay.values()) {
    const last = points.at(-1);
    if (!last || last.goals !== p.goals || last.played !== p.played) points.push(p);
  }
  return { points, ready: points.length >= 4 };
}

/** Một mùa của một cầu thủ ở một giải, từ danh sách ghi bàn của nguồn. `start`: năm bắt đầu mùa. */
export type SeasonGoals = { start: number; league: string; team: { name: string; slug: string } | null; played: number; goals: number; penalties: number | null; /** Lúc chụp, chỉ có ở mùa đang đá. */ recorded_at: string | null };
export type SeasonGoalsLine = SeasonGoals & { label: string; per_match: number | null };

/** Các mùa của một cầu thủ, mùa mới trước; cùng giải cùng mùa mà có cả số đang đá lẫn số đã khép thì lấy số đang đá. */
export function seasonGoals(rows: readonly SeasonGoals[]): SeasonGoalsLine[] {
  const live = new Set(rows.filter((r) => r.recorded_at).map((r) => `${r.start} ${r.league}`));
  return rows
    .filter((r) => r.recorded_at || !live.has(`${r.start} ${r.league}`))
    .toSorted((a, b) => b.start - a.start || b.goals - a.goals || a.league.localeCompare(b.league))
    .map((r) => ({ ...r, label: `${r.start}/${String((r.start + 1) % 100).padStart(2, "0")}`, per_match: r.played > 0 ? r.goals / r.played : null }));
}
