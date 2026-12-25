/**
 * Kiểm chất lượng dữ liệu trận của một mùa giải vòng tròn hai lượt. Hàm thuần: worker gọi sau mỗi lượt nạp,
 * trang gọi lúc dựng để công bố ở /status.json. Chỉ bắt điều chắc chắn sai hoặc rất bất thường; không đoán.
 */
export type CheckMatch = {
  id: number;
  round?: string | null;
  kickoff_at: string;
  kickoff_confirmed?: boolean;
  status: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
};
/** Tỉ số lúc dự đoán được chấm điểm (bảng `prediction_scores`): tỉ số đổi sau đó thì điểm đã công bố là sai. */
export type ScoredAt = { match_id: number; home_score: number; away_score: number };
export type CheckKey = "duplicate_fixture" | "missing_fixture" | "team_twice_in_round" | "finished_in_future" | "stuck_live" | "score_outlier" | "too_close" | "score_changed";
/** `error`: số trên trang có thể đang sai. `warn`: bất thường, cần người xem. */
export type Finding = { check: CheckKey; severity: "error" | "warn"; match_ids: number[]; detail: string };

const HOUR = 3_600_000;
const active = (m: CheckMatch) => m.status !== "cancelled";

/** `league: false` cho cúp: bỏ các phép kiểm chỉ đúng với vòng tròn hai lượt (cặp đấu trùng, thiếu cặp). */
export function checkSeason(matches: readonly CheckMatch[], now: Date, scored: readonly ScoredAt[] = [], { league = true }: { league?: boolean } = {}): Finding[] {
  const out: Finding[] = [];
  const live = matches.filter(active);
  const teams = new Set(live.flatMap((m) => [m.home_team_id, m.away_team_id]));

  // Một cặp (chủ, khách) chỉ gặp nhau một lần trong mùa. Trùng thì bảng xếp hạng đang đếm thừa.
  const pairs = new Map<string, number[]>();
  for (const m of live) pairs.set(`${m.home_team_id}:${m.away_team_id}`, [...(pairs.get(`${m.home_team_id}:${m.away_team_id}`) ?? []), m.id]);
  if (league) for (const ids of pairs.values()) if (ids.length > 1) out.push({ check: "duplicate_fixture", severity: "error", match_ids: ids, detail: `cặp đấu xuất hiện ${ids.length} lần trong mùa` });
  const expected = teams.size * (teams.size - 1);
  if (league && teams.size >= 4 && pairs.size < expected) out.push({ check: "missing_fixture", severity: "warn", match_ids: [], detail: `có ${pairs.size} trên ${expected} cặp đấu của ${teams.size} đội` });

  // Trong một lượt, mỗi đội đá nhiều nhất một trận.
  const rounds = new Map<string, CheckMatch[]>();
  for (const m of live) if (m.round && /^\d+$/.test(m.round)) rounds.set(m.round, [...(rounds.get(m.round) ?? []), m]);
  for (const [round, list] of rounds) {
    const seen = new Map<number, number>();
    const twice = new Set<number>();
    for (const m of list) for (const t of [m.home_team_id, m.away_team_id]) {
      if (seen.has(t)) twice.add(seen.get(t)!).add(m.id);
      else seen.set(t, m.id);
    }
    if (twice.size > 0) out.push({ check: "team_twice_in_round", severity: "warn", match_ids: [...twice].sort((a, b) => a - b), detail: `lượt ${round}: có đội đá hai trận` });
  }

  for (const m of live) {
    const kickoff = new Date(m.kickoff_at).getTime();
    if (m.status === "finished" && kickoff > now.getTime()) out.push({ check: "finished_in_future", severity: "error", match_ids: [m.id], detail: "đã có kết quả nhưng giờ bóng lăn ở tương lai" });
    if ((m.status === "live" || m.status === "halftime") && now.getTime() - kickoff > 4 * HOUR) out.push({ check: "stuck_live", severity: "warn", match_ids: [m.id], detail: "vẫn ghi đang đá sau hơn 4 giờ" });
    if (m.home_score !== null && m.away_score !== null && (Math.max(m.home_score, m.away_score) >= 10 || m.home_score + m.away_score >= 12)) out.push({ check: "score_outlier", severity: "warn", match_ids: [m.id], detail: `tỉ số ${m.home_score}-${m.away_score} hiếm gặp, cần đối chiếu` });
  }

  // Một đội không đá hai trận cách nhau dưới 40 giờ. Chỉ xét trận đã chốt giờ và chưa hoãn.
  const byTeam = new Map<number, CheckMatch[]>();
  for (const m of live) if (m.status !== "postponed" && m.kickoff_confirmed !== false) for (const t of [m.home_team_id, m.away_team_id]) byTeam.set(t, [...(byTeam.get(t) ?? []), m]);
  const close = new Map<string, number[]>();
  for (const list of byTeam.values()) {
    const sorted = [...list].sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
    for (let i = 1; i < sorted.length; i++) {
      const [a, b] = [sorted[i - 1]!, sorted[i]!];
      if (new Date(b.kickoff_at).getTime() - new Date(a.kickoff_at).getTime() < 40 * HOUR) close.set(`${a.id}:${b.id}`, [a.id, b.id]);
    }
  }
  for (const ids of close.values()) out.push({ check: "too_close", severity: "warn", match_ids: ids, detail: "một đội có hai trận cách nhau dưới 40 giờ" });

  const byId = new Map(matches.map((m) => [m.id, m]));
  const changed = new Set<number>();
  for (const s of scored) {
    const m = byId.get(s.match_id);
    if (m && !changed.has(m.id) && (m.status !== "finished" || m.home_score !== s.home_score || m.away_score !== s.away_score)) {
      changed.add(m.id);
      out.push({ check: "score_changed", severity: "error", match_ids: [m.id], detail: `dự đoán đã chấm theo ${s.home_score}-${s.away_score}, nay trận ghi ${m.status === "finished" ? `${m.home_score}-${m.away_score}` : m.status}` });
    }
  }
  return out;
}

/** Gộp theo loại kiểm để công bố: bao nhiêu chỗ, nặng tới đâu, vài trận làm ví dụ. */
export type CheckSummary = { check: CheckKey; severity: "error" | "warn"; count: number; match_ids: number[]; detail: string };
export function summarise(findings: readonly Finding[]): CheckSummary[] {
  const by = new Map<CheckKey, Finding[]>();
  for (const f of findings) by.set(f.check, [...(by.get(f.check) ?? []), f]);
  return [...by].map(([check, list]) => ({ check, severity: list[0]!.severity, count: list.length, match_ids: [...new Set(list.flatMap((f) => f.match_ids))].slice(0, 6), detail: list[0]!.detail }));
}
