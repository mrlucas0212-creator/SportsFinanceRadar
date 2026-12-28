import type { NewsItem } from "./article-view.ts";
import type { Locale } from "./i18n.ts";
import { LEAGUES } from "./leagues.ts";
import { outcomeOf } from "./match-view.ts";
import type { Match, Team } from "./football-view.ts";

/** Trận của một bài, đủ để vẽ thẻ tin: hai đội, giờ đá hoặc tỉ số, ba xác suất đã khoá. */
export type Side = Pick<Team, "id" | "short_name" | "code" | "crest">;
export type MatchFace = { match: Match; home: Side; away: Side; season_start: string; p: { p_home: number; p_draw: number; p_away: number } | null };
export type Faces = Map<number, MatchFace>;

const faceOf = (a: NewsItem, faces: Faces) => (a.match_id === null ? undefined : faces.get(a.match_id));
const done = (f: MatchFace) => outcomeOf(f.match) !== null;

/** Các ô lọc: chỉ những giải có bài, theo thứ tự giải của trang; "tài chính" khi có bài loại đó. Dưới hai ô thì lọc không có ích, trả rỗng. */
export function newsFilters(locale: Locale, items: readonly Pick<NewsItem, "league" | "kind">[]): { key: string; label: string; count: number }[] {
  const leagues = LEAGUES.map((l) => ({ key: l.key as string, label: l.name[locale], count: items.filter((a) => a.league === l.key).length }));
  const all = [...leagues, { key: "finance", label: locale === "vi" ? "Tài chính" : "Finance", count: items.filter((a) => a.kind === "finance").length }].filter((f) => f.count > 0);
  return all.length < 2 ? [] : all;
}
export const byFilter = <T extends Pick<NewsItem, "league" | "kind">>(items: readonly T[], key: string | null): T[] => (key === null ? [...items] : items.filter((a) => (key === "finance" ? a.kind === "finance" : a.league === key)));

/**
 * Xếp tin theo việc người đọc cần: bài về trận chưa đá (trận gần nhất trước), bài đã có kết quả để đối chiếu, rồi các bài khác.
 * Bài nổi bật là bài của trận sắp đá gần nhất; không có thì bài mới nhất. Mỗi bài chỉ xuất hiện một lần.
 */
export function arrangeNews(items: readonly NewsItem[], faces: Faces, now: number): { lead: NewsItem | null; upcoming: NewsItem[]; checked: NewsItem[]; more: NewsItem[] } {
  const kick = (a: NewsItem) => Date.parse(faceOf(a, faces)!.match.kickoff_at);
  const open = items.filter((a) => { const f = faceOf(a, faces); return f && !done(f); }).sort((a, b) => kick(a) - kick(b));
  const lead = open.find((a) => kick(a) > now) ?? items[0] ?? null;
  const rest = (list: NewsItem[]) => list.filter((a) => a !== lead);
  return { lead, upcoming: rest(open), checked: rest(items.filter((a) => { const f = faceOf(a, faces); return f !== undefined && done(f); })), more: rest(items.filter((a) => !faceOf(a, faces))) };
}

/** Khả năng mô hình đánh giá cao nhất có xảy ra không; chưa có kết quả hoặc chưa khoá dự đoán thì null. */
export function modelHit(f: MatchFace): boolean | null {
  const outcome = outcomeOf(f.match);
  if (!outcome || !f.p) return null;
  const got = outcome === "home" ? f.p.p_home : outcome === "draw" ? f.p.p_draw : f.p.p_away;
  return got >= Math.max(f.p.p_home, f.p.p_draw, f.p.p_away);
}

/** Số bài mỗi trang của danh sách tin và trang tác giả. */
export const PAGE_SIZE = 24;
export const PAGE_PARAM: Record<Locale, string> = { vi: "trang", en: "page" };
/** Số trang trong đường dẫn: chỉ nhận số nguyên từ 1 viết đúng một cách; khác đi là null (trang trả 404), để không có vô số địa chỉ cho cùng nội dung. */
export function pageOf(raw: string | string[] | undefined): number | null {
  if (raw === undefined) return 1;
  return typeof raw === "string" && /^[1-9]\d{0,3}$/.test(raw) ? Number(raw) : null;
}
export const pagesOf = (count: number) => Math.max(1, Math.ceil(count / PAGE_SIZE));
/** Đường dẫn của một trang; trang 1 không mang tham số, nên mỗi trang có đúng một địa chỉ. */
export function pageHref(base: string, locale: Locale, page: number, filter?: { param: string; key: string } | null): string {
  const query = new URLSearchParams([...(filter ? [[filter.param, filter.key]] : []), ...(page > 1 ? [[PAGE_PARAM[locale], String(page)]] : [])]).toString();
  return query ? `${base}?${query}` : base;
}

export const NEWS_TEXT = {
  vi: {
    filter: "Lọc tin", every: "Tất cả", lead: "Trận gần nhất", newest: "Mới nhất", upcoming: "Sắp đá", checked: "Đã đá: Radar AI đúng hay sai", more: "Phân tích và giải thích",
    model: "Radar AI", hit: "Radar AI đúng", miss: "Radar AI sai", home: "Tin mới", next: "Đọc tiếp", pages: "Các trang tin", newer: "Bài mới hơn", older: "Bài cũ hơn", page: (n: number, of: number) => `Trang ${n}/${of}`, titled: (title: string, n: number) => `${title}, trang ${n}`,
    empty: "Chưa có bài nào. Trong lúc chờ, xem:", links: { home: "Lịch và kết quả", score: "Bảng điểm của Radar AI" }, share: (p: number[]) => `Radar AI: chủ nhà thắng ${p[0]}%, hoà ${p[1]}%, khách thắng ${p[2]}%`,
  },
  en: {
    filter: "Filter news", every: "All", lead: "Next up", newest: "Latest", upcoming: "Coming up", checked: "Played: did Radar AI get it right?", more: "Analysis and explainers",
    model: "Radar AI", hit: "Radar AI got it right", miss: "Radar AI got it wrong", home: "Latest news", next: "Read next", pages: "News pages", newer: "Newer", older: "Older", page: (n: number, of: number) => `Page ${n} of ${of}`, titled: (title: string, n: number) => `${title}, page ${n}`,
    empty: "No articles yet. In the meantime:", links: { home: "Fixtures and results", score: "Radar AI's scoreboard" }, share: (p: number[]) => `Radar AI: home win ${p[0]}%, draw ${p[1]}%, away win ${p[2]}%`,
  },
} as const;

/** Bài đọc tiếp: cùng giải trước, rồi mới nhất. */
export const nextReads = (items: readonly NewsItem[], current: { slug: string; league: string | null }, limit = 3): NewsItem[] => {
  const others = items.filter((a) => a.slug !== current.slug);
  return [...others.filter((a) => a.league !== null && a.league === current.league), ...others.filter((a) => a.league === null || a.league !== current.league)].slice(0, limit);
};
