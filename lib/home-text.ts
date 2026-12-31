import type { Locale } from "./i18n.ts";

/** Chữ của trang chủ. Mỗi ngôn ngữ viết riêng. */
export const HOME_TEXT = {
  vi: {
    leagues: "Giải đấu", spot: "Trận tâm điểm", spotMine: "Trận của đội bạn", closest: "Cân sức nhất 24 giờ tới", win: "thắng", draw: "Hoà", lockedNote: "Radar AI đã khoá dự đoán trước giờ bóng lăn", preview: "Đọc nhận định", open: "Xem trận đấu",
    started: "Đã tới giờ đá", waiting: "Chờ kết quả", showMore: (n: number) => `Xem thêm ${n} trận`, mine: "Đội của bạn",
    board: "Lịch và kết quả", today: "Nay", filterAll: "Tất cả", filterLive: (n: number) => `Đang đá ${n}`, filterNext: "Sắp đá", filterDone: "Kết thúc", days: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
    empty: "Không có trận nào của các giải Sports Finance Radar theo dõi trong ngày này.", emptyFilter: "Không có trận nào khớp bộ lọc trong ngày này.",
    full: "KT", tbc: "Chưa chốt giờ", model: "Radar AI", right: "Radar AI đúng", wrong: "Radar AI sai", locked: (h: number, d: number, a: number) => `Radar AI đã khoá: chủ nhà ${h}%, hoà ${d}%, khách ${a}%`,
    questions: "Câu hỏi của mùa", layer: "Radar AI", titleQ: (team: string, league: string) => `${team} vô địch ${league}?`,
    asOf: () => "Theo mô phỏng phần còn lại của mùa. Không phải tỷ lệ cược.", next: (team: string, p: number) => `Kế tiếp: ${team} ${p}%`,
    delay: "Tỉ số trận đang đá tự cập nhật, thường chậm 2 đến 5 phút so với trên sân.", count: (n: number) => `${n} trận`,
  },
  en: {
    leagues: "Competitions", spot: "Match in focus", spotMine: "Your team plays", closest: "Tightest call in the next 24 hours", win: "to win", draw: "Draw", lockedNote: "Radar AI locked this forecast before kick-off", preview: "Read the preview", open: "Open the match",
    started: "Kick-off time reached", waiting: "Awaiting result", showMore: (n: number) => `Show ${n} more ${n === 1 ? "match" : "matches"}`, mine: "Your team",
    board: "Fixtures and results", today: "Today", filterAll: "All", filterLive: (n: number) => `In play ${n}`, filterNext: "Upcoming", filterDone: "Finished", days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    empty: "No matches on this day in the competitions Sports Finance Radar follows.", emptyFilter: "No matches fit this filter on this day.",
    full: "FT", tbc: "Time to be confirmed", model: "Radar AI", right: "Radar AI right", wrong: "Radar AI wrong", locked: (h: number, d: number, a: number) => `Locked Radar AI forecast: home ${h}%, draw ${d}%, away ${a}%`,
    questions: "Questions of the season", layer: "Radar AI", titleQ: (team: string, league: string) => `${team} to win ${league}?`,
    asOf: () => "From simulations of the rest of the season. Not betting odds.", next: (team: string, p: number) => `Next: ${team} ${p}%`,
    delay: "Scores of matches in play update on their own, usually 2 to 5 minutes behind the pitch.", count: (n: number) => `${n} ${n === 1 ? "match" : "matches"}`,
  },
} as const;

export type HomeText = (typeof HOME_TEXT)[Locale];

export type BoardTeam = { name: string; /** Để nhận ra đội người đọc đã chọn; đội không có trang riêng thì null. */ slug: string | null; code: string | null; crest: string | null; /** Hạng hiện tại ở giải trong nước. */ rank?: number; /** Năm trận gần nhất, cũ trước: chuỗi W, D, L. */ form?: string };
export type BoardMatch = { id: number; iso: string; confirmed: boolean; done: boolean; home: BoardTeam; away: BoardTeam; score: [number, number] | null; href: string | null; p: [number, number, number] | null; /** Tỉ số có khả năng cao nhất trong bản đã khoá: chủ, khách, xác suất. */ likely?: [number, number, number]; /** Bài nhận định đã đăng. */ article?: string | null };
/** Đối chiếu dự đoán đã khoá với kết quả: `outcome` là 0 chủ nhà, 1 hoà, 2 khách; đúng khi đó là khả năng Radar AI cho cao nhất, cùng cách tính với Bảng điểm. */
export function verdict(p: readonly [number, number, number], [home, away]: readonly [number, number]): { outcome: 0 | 1 | 2; hit: boolean } {
  const outcome = home > away ? 0 : home === away ? 1 : 2;
  return { outcome, hit: p[outcome] >= Math.max(...p) };
}

/** Mã của chỗ đặt bảng xem nhanh ở cột phải; cột này chỉ có từ bề ngang 1280px. */
export const PEEK_SLOT = "xem-nhanh";
/** Bấm một trận: chỉ cú bấm chuột trái bình thường mới mở xem nhanh. Bàn phím, trình đọc màn hình (`detail` = 0) và mở thẻ mới vẫn đi tới trang trận như mọi liên kết. */
export const opensPeek = (e: { button: number; detail: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) => e.button === 0 && e.detail > 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export type BoardGroup = { key: string; name: string; href: string; emblem: string; matches: BoardMatch[] };

/** Ngày (YYYY-MM-DD) của một thời điểm theo múi giờ cho trước. */
export const dayIn = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** Dải ngày quanh hôm nay: `before` ngày trước tới `after` ngày sau. */
export function dayStrip(today: string, before = 3, after = 4): string[] {
  const base = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: before + after + 1 }, (_, i) => new Date(base + (i - before) * 86_400_000).toISOString().slice(0, 10));
}

export type BoardState = "live" | "next" | "done";
export type BoardFilter = "all" | BoardState;

/** Trận của một ngày theo múi giờ người xem, giữ nhóm theo giải, bỏ giải không có trận. Trận chưa chốt giờ xếp theo ngày UTC của nguồn. `states`: trạng thái mới hơn bản dựng sẵn, theo mã trận. */
export function boardFor(groups: BoardGroup[], day: string, timeZone: string, filter: BoardFilter, states: ReadonlyMap<number, BoardState> = new Map()): BoardGroup[] {
  const stateOf = (m: BoardMatch): BoardState => (m.done ? "done" : states.get(m.id) ?? "next");
  return groups
    .map((g) => ({ ...g, matches: g.matches.filter((m) => (m.confirmed ? dayIn(m.iso, timeZone) : m.iso.slice(0, 10)) === day && (filter === "all" || filter === stateOf(m))) }))
    .filter((g) => g.matches.length > 0);
}

/** Cắt danh sách trận của một ngày ở `limit` trận, giữ thứ tự giải; trả thêm số trận còn lại. Chỉ dư một hai trận thì hiện hết, khỏi bắt bấm. */
export function trimBoard(groups: BoardGroup[], limit: number): { shown: BoardGroup[]; rest: number } {
  const total = groups.reduce((n, g) => n + g.matches.length, 0);
  if (total <= limit + 2) return { shown: groups, rest: 0 };
  let left = limit;
  const shown = groups.flatMap((g) => {
    const matches = g.matches.slice(0, left);
    left -= matches.length;
    return matches.length > 0 ? [{ ...g, matches }] : [];
  });
  return { shown, rest: total - limit };
}

export type SpotMatch = BoardMatch & { league: string; /** Bài nhận định của trận, nếu đã đăng. */ article: string | null };
export type Spot = { match: SpotMatch; why: "mine" | "closest" | "article" };

const HOUR = 3_600_000;
/** Từ giờ bóng lăn tới lúc này trận vẫn được coi là đang diễn ra hoặc vừa xong. */
export const PLAYING = 2 * HOUR;
/** Khoảng cách giữa hai khả năng lớn nhất: càng nhỏ trận càng khó đoán. */
const gap = (m: BoardMatch) => { const [a, b] = [...m.p!].sort((x, y) => y - x); return a! - b!; };

/**
 * Trận tâm điểm: trận của đội người đọc đã chọn nếu sắp đá; nếu không thì trong 24 giờ kể từ trận sớm nhất còn chưa xong,
 * ưu tiên trận có bài nhận định, rồi tới trận cân sức nhất. Chỉ xét trận đã khoá dự đoán. `candidates` phải xếp theo giờ đá.
 */
export function pickSpot(candidates: readonly SpotMatch[], now: number, mine: string | null): Spot | null {
  const open = candidates.filter((m) => m.p && m.confirmed && !m.done && Date.parse(m.iso) + PLAYING > now);
  const own = mine === null ? undefined : open.find((m) => m.home.slug === mine || m.away.slug === mine);
  if (own) return { match: own, why: "mine" };
  if (!open[0]) return null;
  const until = Math.max(Date.parse(open[0].iso), now) + 24 * HOUR;
  const near = open.filter((m) => Date.parse(m.iso) <= until);
  const tightest = (list: SpotMatch[]) => list.reduce((best, m) => (gap(m) < gap(best) ? m : best));
  const written = near.filter((m) => m.article);
  const match = tightest(written.length > 0 ? written : near);
  return { match, why: match === tightest(near) ? "closest" : "article" };
}

/** "Còn 1 ngày 3 giờ", "Còn 3 giờ 12 phút"; đã tới giờ thì null. */
export function countdown(ms: number, locale: Locale): string | null {
  if (ms <= 0) return null;
  const minutes = Math.ceil(ms / 60_000), h = Math.floor(minutes / 60), d = Math.floor(h / 24);
  const part = (n: number, vi: string, en: string) => (n === 0 ? "" : locale === "vi" ? `${n} ${vi}` : `${n} ${en}${n === 1 ? "" : "s"}`);
  const parts = d > 0 ? [part(d, "ngày", "day"), part(h % 24, "giờ", "hour")] : [part(h, "giờ", "hour"), part(minutes % 60, "phút", "minute")];
  return `${locale === "vi" ? "Còn" : "In"} ${parts.filter(Boolean).join(" ")}`;
}
