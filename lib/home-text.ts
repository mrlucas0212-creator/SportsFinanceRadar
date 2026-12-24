import type { Locale } from "./i18n.ts";

/** Chữ của trang chủ. Mỗi ngôn ngữ viết riêng. */
export const HOME_TEXT = {
  vi: {
    featured: "Giải đấu nổi bật", all: "Tất cả giải đấu", europe: "Châu Âu", more: "Giải mới sẽ được thêm khi đã có nguồn dữ liệu hợp lệ. Dự báo chỉ có ở giải mô hình đã được kiểm.",
    board: "Lịch và kết quả", today: "Nay", filterAll: "Tất cả", filterNext: "Sắp đá", filterDone: "Kết thúc", days: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
    empty: "Không có trận nào của các giải Sports Finance Radar theo dõi trong ngày này.", emptyFilter: "Không có trận nào khớp bộ lọc trong ngày này.",
    full: "KT", tbc: "Chưa chốt giờ", model: "Mô hình", locked: (h: number, d: number, a: number) => `Mô hình đã khoá: chủ nhà ${h}%, hoà ${d}%, khách ${a}%`,
    questions: "Câu hỏi của mùa", layer: "Mô hình", titleQ: (team: string, league: string) => `${team} vô địch ${league}?`,
    asOf: (n: number) => `Theo ${n.toLocaleString("vi-VN")} lần mô phỏng phần còn lại của mùa. Không phải tỷ lệ cược.`, next: (team: string, p: number) => `Kế tiếp: ${team} ${p}%`,
    delay: "Tỉ số cập nhật vài giờ một lần, không phải trực tiếp.", count: (n: number) => `${n} trận`,
  },
  en: {
    featured: "Featured competitions", all: "All competitions", europe: "Europe", more: "More competitions will follow once a legitimate data source is in place. Forecasts appear only where the model has been tested.",
    board: "Fixtures and results", today: "Today", filterAll: "All", filterNext: "Upcoming", filterDone: "Finished", days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    empty: "No matches on this day in the competitions Sports Finance Radar follows.", emptyFilter: "No matches fit this filter on this day.",
    full: "FT", tbc: "Time to be confirmed", model: "Model", locked: (h: number, d: number, a: number) => `Locked model forecast: home ${h}%, draw ${d}%, away ${a}%`,
    questions: "Questions of the season", layer: "Model", titleQ: (team: string, league: string) => `${team} to win ${league}?`,
    asOf: (n: number) => `From ${n.toLocaleString("en-GB")} simulations of the rest of the season. Not betting odds.`, next: (team: string, p: number) => `Next: ${team} ${p}%`,
    delay: "Scores update every few hours; they are not live.", count: (n: number) => `${n} matches`,
  },
} as const;

export type HomeText = (typeof HOME_TEXT)[Locale];

export type BoardTeam = { name: string; code: string | null; crest: string | null };
export type BoardMatch = { id: number; iso: string; confirmed: boolean; done: boolean; home: BoardTeam; away: BoardTeam; score: [number, number] | null; href: string | null; p: [number, number, number] | null };
export type BoardGroup = { key: string; name: string; href: string; emblem: string; matches: BoardMatch[] };

/** Ngày (YYYY-MM-DD) của một thời điểm theo múi giờ cho trước. */
export const dayIn = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** Dải ngày quanh hôm nay: `before` ngày trước tới `after` ngày sau. */
export function dayStrip(today: string, before = 3, after = 4): string[] {
  const base = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: before + after + 1 }, (_, i) => new Date(base + (i - before) * 86_400_000).toISOString().slice(0, 10));
}

/** Trận của một ngày theo múi giờ người xem, giữ nhóm theo giải, bỏ giải không có trận. Trận chưa chốt giờ xếp theo ngày UTC của nguồn. */
export function boardFor(groups: BoardGroup[], day: string, timeZone: string, filter: "all" | "next" | "done"): BoardGroup[] {
  return groups
    .map((g) => ({ ...g, matches: g.matches.filter((m) => (m.confirmed ? dayIn(m.iso, timeZone) : m.iso.slice(0, 10)) === day && (filter === "all" || (filter === "done") === m.done)) }))
    .filter((g) => g.matches.length > 0);
}
