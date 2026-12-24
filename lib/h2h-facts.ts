import type { Locale } from "./i18n.ts";

/**
 * Điều rút ra từ các lần hai đội gặp nhau: ai đang không thua ai, sân này nghiêng về ai, hai đội có hay cùng ghi bàn, mỗi trận bao nhiêu bàn.
 * Hàm thuần. Chỉ nói khi có đủ lần gặp, và không diễn đạt theo kiểu mốc cá cược.
 */
type Meeting = { played_on: string; home_team_id: number; away_team_id: number; home_score: number; away_score: number };
export type H2hFact =
  | { kind: "unbeaten"; team: "home" | "away"; length: number }
  | { kind: "fortress"; length: number }
  | { kind: "both_scored"; count: number; of: number }
  | { kind: "goals"; mean: number; of: number };

const MIN_RUN = 3, MIN_SAMPLE = 4, RECENT = 6;

/** `homeId`: đội chủ nhà của trận đang xem. Các lần gặp không cần xếp sẵn. */
export function h2hFacts(meetings: readonly Meeting[], homeId: number): H2hFact[] {
  const rows = [...meetings].sort((a, b) => b.played_on.localeCompare(a.played_on));
  const gap = (m: Meeting) => (m.home_team_id === homeId ? m.home_score - m.away_score : m.away_score - m.home_score);
  const run = (list: Meeting[], test: (m: Meeting) => boolean) => { const stop = list.findIndex((m) => !test(m)); return stop === -1 ? list.length : stop; };
  const out: H2hFact[] = [];
  const home = run(rows, (m) => gap(m) >= 0), away = run(rows, (m) => gap(m) <= 0);
  // Toàn hoà thì cả hai cùng "không thua": không kể bên nào.
  if (home >= MIN_RUN && home > away) out.push({ kind: "unbeaten", team: "home", length: home });
  if (away >= MIN_RUN && away > home) out.push({ kind: "unbeaten", team: "away", length: away });
  const here = rows.filter((m) => m.home_team_id === homeId);
  const fortress = run(here, (m) => m.home_score >= m.away_score);
  // Sân nhà chỉ đáng nói thêm khi nó cho biết điều khác với chuỗi không thua chung.
  if (fortress >= MIN_RUN && fortress !== home) out.push({ kind: "fortress", length: fortress });
  const recent = rows.slice(0, RECENT);
  if (recent.length >= MIN_SAMPLE) {
    const both = recent.filter((m) => m.home_score > 0 && m.away_score > 0).length;
    if (both / recent.length >= 0.75 || both / recent.length <= 0.25) out.push({ kind: "both_scored", count: both, of: recent.length });
    out.push({ kind: "goals", mean: recent.reduce((sum, m) => sum + m.home_score + m.away_score, 0) / recent.length, of: recent.length });
  }
  return out;
}

type Names = { home: string; away: string };
export function h2hText(locale: Locale, facts: readonly H2hFact[], names: Names): string[] {
  const one = (x: number) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return facts.map((f) => {
    if (f.kind === "unbeaten") {
      const [a, b] = f.team === "home" ? [names.home, names.away] : [names.away, names.home];
      return locale === "vi" ? `${a} không thua ${b} trong ${f.length} lần gặp gần nhất ở giải.` : `${a} are unbeaten in their last ${f.length} league meetings with ${b}.`;
    }
    if (f.kind === "fortress") return locale === "vi" ? `Trên sân nhà, ${names.home} không thua ${names.away} trong ${f.length} lần tiếp đón gần nhất.` : `At home, ${names.home} are unbeaten in their last ${f.length} league meetings with ${names.away}.`;
    if (f.kind === "both_scored") return locale === "vi" ? `Cả hai đội cùng ghi bàn ở ${f.count} trong ${f.of} lần gặp gần nhất.` : `Both sides scored in ${f.count} of the last ${f.of} meetings.`;
    return locale === "vi" ? `${f.of} lần gặp gần nhất có trung bình ${one(f.mean)} bàn mỗi trận.` : `The last ${f.of} meetings averaged ${one(f.mean)} goals a game.`;
  });
}
export const H2H_TITLE: Record<Locale, string> = { vi: "Điều rút ra từ các lần gặp", en: "What the meetings show" };
