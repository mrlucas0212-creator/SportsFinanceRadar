import type { Match, Standing } from "./football-view.ts";
import type { Locale } from "./i18n.ts";

export const CUP_PATH = (locale: Locale) => `/${locale}/champions-league`;
export const CUP_NAME = "Champions League";

/** Vòng phân hạng một bảng chung (Champions League từ 2024/25), đọc từ `seasons.rules.league_phase`. */
export type LeaguePhase = { teams: number; matches_each: number; direct_to_rank: number; playoff_to_rank: number };
export type Zone = "direct" | "playoff" | "out";

export function parseLeaguePhase(rules: unknown): LeaguePhase | null {
  const p = (rules as { league_phase?: Record<string, unknown> } | null)?.league_phase;
  const n = (k: string) => (p && Number.isInteger(p[k]) && Number(p[k]) >= 1 ? Number(p[k]) : null);
  const [teams, matches_each, direct_to_rank, playoff_to_rank] = [n("teams"), n("matches_each"), n("direct_to_rank"), n("playoff_to_rank")];
  if (!teams || !matches_each || !direct_to_rank || !playoff_to_rank || direct_to_rank >= playoff_to_rank || playoff_to_rank >= teams) return null;
  return { teams, matches_each, direct_to_rank, playoff_to_rank };
}

export const zoneOf = (rank: number, phase: LeaguePhase): Zone => (rank <= phase.direct_to_rank ? "direct" : rank <= phase.playoff_to_rank ? "playoff" : "out");

/** Ghi một xác suất thành phần trăm: không làm tròn thành 0% hay 100% khi mô phỏng vẫn còn thấy khả năng ngược lại. */
export function chance(p: number): string {
  if (p <= 0) return "0%";
  if (p >= 1) return "100%";
  if (p < 0.01) return "<1%";
  if (p > 0.99) return ">99%";
  return `${Math.round(p * 100)}%`;
}

/** Trận vòng phân hạng có `round` là số lượt; trận đấu loại mang tên vòng (`last-16`…). */
export const isLeaguePhase = (m: Pick<Match, "round">) => m.round !== null && /^\d+$/.test(m.round);

const ROUND: Record<Locale, Record<string, string>> = {
  vi: { playoffs: "Play-off", "last-16": "Vòng 1/8", "quarter-finals": "Tứ kết", "semi-finals": "Bán kết", final: "Chung kết" },
  en: { playoffs: "Knockout play-offs", "last-16": "Round of 16", "quarter-finals": "Quarter-finals", "semi-finals": "Semi-finals", final: "Final" },
};
/** Tên vòng cho người đọc; vòng lạ thì null, không đoán. */
export const cupRound = (locale: Locale, m: Pick<Match, "round">): string | null =>
  m.round === null ? null : isLeaguePhase(m) ? (locale === "vi" ? `Lượt ${m.round}` : `Matchday ${m.round}`) : (ROUND[locale][m.round] ?? null);

/** Các lượt trận theo thứ tự, mỗi lượt kèm số trận đã xong. */
export function matchdays(matches: Match[]): { round: string; matches: Match[]; finished: number }[] {
  const by = new Map<string, Match[]>();
  for (const m of matches.filter(isLeaguePhase)) by.set(m.round!, [...(by.get(m.round!) ?? []), m]);
  return [...by].sort((a, b) => Number(a[0]) - Number(b[0])).map(([round, ms]) => ({ round, matches: ms, finished: ms.filter((m) => m.status === "finished").length }));
}

/**
 * Các cặp play-off nếu bảng dừng ở đây (điều 19.02): hạng 9–10 gặp 23–24, 11–12 gặp 21–22, 13–14 gặp 19–20, 15–16 gặp 17–18;
 * trong mỗi nhóm, bốc thăm quyết định ai gặp ai. Chỉ đúng cho thể thức 8 suất thẳng, 16 suất play-off; khác thì trả rỗng.
 * Hạng lấy theo thứ tự dòng của bảng, kể cả khi hai đội đang cùng hạng.
 */
export function playoffGroups(table: Standing[], phase: LeaguePhase): { seeded: Standing[]; unseeded: Standing[] }[] {
  if (phase.direct_to_rank !== 8 || phase.playoff_to_rank !== 24 || table.length < 24) return [];
  const at = (position: number) => table[position - 1]!;
  return [[9, 10, 23, 24], [11, 12, 21, 22], [13, 14, 19, 20], [15, 16, 17, 18]].map(([a, b, c, d]) => ({ seeded: [at(a!), at(b!)], unseeded: [at(c!), at(d!)] }));
}
