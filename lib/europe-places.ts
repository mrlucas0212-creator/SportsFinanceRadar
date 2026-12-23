import type { Locale } from "./i18n.ts";

/**
 * Suất cúp châu Âu ngoài Champions League, theo bảng phân suất của UEFA khai báo trong `seasons.rules.europe`.
 * Đây là vị trí gốc: suất dời xuống đội kế tiếp khi đội đoạt cúp quốc gia đã có vé, nên trang luôn ghi kèm điều kiện.
 */
export type EuropePlace = { key: "europa" | "conference"; rank: number };

export function parseEuropePlaces(rules: unknown): EuropePlace[] {
  const europe = (rules as { europe?: { europa_rank?: unknown; conference_rank?: unknown } } | null)?.europe;
  const rank = (v: unknown) => (Number.isInteger(v) && Number(v) >= 1 ? Number(v) : null);
  const [europa, conference] = [rank(europe?.europa_rank), rank(europe?.conference_rank)];
  return [...(europa ? [{ key: "europa" as const, rank: europa }] : []), ...(conference ? [{ key: "conference" as const, rank: conference }] : [])];
}

/** Ở Anh, suất Conference League thuộc về đội vô địch Cúp Liên đoàn chứ không theo hạng. */
export const conferenceByLeagueCup = (rules: unknown): boolean => (rules as { europe?: { conference_via?: unknown } } | null)?.europe?.conference_via === "league_cup";

/** Một dải liền trên biểu đồ vị trí; null khi chưa khai báo hoặc các hạng không liền nhau. */
export function europeBand(places: EuropePlace[]): { from: number; to: number } | null {
  if (places.length === 0) return null;
  const ranks = places.map((p) => p.rank).sort((a, b) => a - b);
  return ranks.every((r, i) => i === 0 || r === ranks[i - 1]! + 1) ? { from: ranks[0]!, to: ranks.at(-1)! } : null;
}

const TEXT = {
  vi: { label: "Cúp châu Âu khác", europa: (r: number) => `hạng ${r} dự Europa League`, conference: (r: number) => `hạng ${r} dự Conference League`,
    leagueCup: "Suất Conference League thuộc về đội vô địch Cúp Liên đoàn.",
    note: (parts: string) => `Theo bảng phân suất mùa 2026/27 của UEFA: ${parts}. Một suất Europa League nữa dành cho đội vô địch cúp quốc gia; nếu đội đó đã có vé thì suất dời xuống đội kế tiếp trên bảng. UEFA chốt bảng cho mùa sau khi mùa này kết thúc.` },
  en: { label: "Other European places", europa: (r: number) => `${ordinal(r)} place enters the Europa League`, conference: (r: number) => `${ordinal(r)} place enters the Conference League`,
    leagueCup: "The Conference League place goes to the League Cup winner.",
    note: (parts: string) => `Under UEFA's 2026/27 access list: ${parts}. One more Europa League place goes to the domestic cup winner; if that club has already qualified, the place passes down the table. UEFA confirms next season's list once this season ends.` },
} as const;

function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${tail}`;
}

export const europeLabel = (locale: Locale) => TEXT[locale].label;

export function europeNote(locale: Locale, places: EuropePlace[], leagueCup = false): string | null {
  if (places.length === 0) return null;
  const parts = places.map((p) => TEXT[locale][p.key](p.rank)).join(locale === "vi" ? ", " : "; ");
  return TEXT[locale].note(parts) + (leagueCup ? ` ${TEXT[locale].leagueCup}` : "");
}
