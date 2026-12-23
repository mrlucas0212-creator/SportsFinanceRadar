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
