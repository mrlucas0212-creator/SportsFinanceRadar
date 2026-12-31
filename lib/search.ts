import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";
import type { SportKey } from "./sports.ts";

/** Tìm kiếm chạy trong trình duyệt trên một danh sách nhỏ dựng sẵn; không gửi từ khoá về máy chủ. Hàm thuần. */
export type SearchKind = "league" | "team" | "term" | "series" | "article" | "knowledge";
export type SearchItem = { kind: SearchKind; name: string; /** Tên gọi khác, mỗi tên một phần tử: mã ba chữ, tên ngắn, biệt danh. */ aliases?: string[]; /** Dòng phụ: giải của đội, nhóm thuật ngữ. */ sub?: string; /** Nội dung để tìm trong: tóm tắt bài, lời giải thích thuật ngữ. Khớp ở đây xếp sau mọi kiểu khớp tên. */ text?: string; href: string; crest?: string | null; code?: string | null; /** Giải của môn khác: vẽ biểu tượng môn thay cho biểu trưng. */ sport?: SportKey };

const PATHS: Record<Locale, string> = { vi: "/vi/tim-kiem", en: "/en/search" };
export const searchPath = (locale: Locale) => PATHS[locale];
/** Danh sách để tìm, trang tìm kiếm tải khi mở. Tệp tĩnh. */
export const searchFile = (locale: Locale) => `/tim-kiem.${locale}.json`;
export const searchAlternates = (locale: Locale) => ({
  canonical: PATHS[locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[l]])), "x-default": PATHS[DEFAULT_LOCALE] },
});

/** Bỏ dấu và viết thường, để "bao dao nha" tìm ra "Bồ Đào Nha". */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();

const SPLIT = /[^\p{L}\p{N}]+/u;
/** Mọi từ của câu hỏi đều là đầu một từ nào đó trong văn bản, không cần liền nhau: "villa leeds" khớp "Aston Villa – Leeds United". */
const allWords = (t: string, q: string) => {
  const words = t.split(SPLIT);
  return q.split(SPLIT).filter(Boolean).every((w) => words.some((x) => x.startsWith(w)));
};

/**
 * Điểm khớp: 0 là trùng hẳn, 1 bắt đầu bằng, 2 một từ bắt đầu bằng, 3 chứa hoặc đủ mọi từ; null là không khớp.
 * Trùng hẳn một tên gọi khác ("mu") xếp ngay sau trùng hẳn tên chính; các kiểu khớp khác xếp sau tên chính một bậc. Khớp trong nội dung (`text`) là 6: luôn sau mọi kiểu khớp tên.
 */
function score(item: SearchItem, q: string): number | null {
  const rank = (text: string) => {
    const t = fold(text);
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (t.split(/[\s\-–.]+/).some((w) => w.startsWith(q))) return 2;
    return t.includes(q) || allWords(t, q) ? 3 : null;
  };
  const byName = rank(item.name);
  const byAlias = (item.aliases ?? []).map(rank).filter((r) => r !== null).map((r) => (r === 0 ? 0.5 : r + 1));
  if (byName !== null || byAlias.length > 0) return Math.min(byName ?? 9, ...byAlias);
  if (!item.text) return null;
  // Trong nội dung dài chỉ nhận cụm liền nhau, bắt đầu ở đầu một từ. Nhận các từ rời nhau thì "san nha" khớp cả đoạn có "sản xuất" và "nhà đầu tư".
  return ` ${fold(item.text).split(SPLIT).join(" ")}`.includes(` ${q.split(SPLIT).filter(Boolean).join(" ")}`) ? 6 : null;
}

const ORDER: Record<SearchKind, number> = { league: 0, team: 1, series: 2, term: 3, knowledge: 4, article: 5 };

export function searchItems(items: readonly SearchItem[], query: string, limit = 20): SearchItem[] {
  const q = fold(query);
  if (q.length < 2) return [];
  return items
    .map((item) => ({ item, s: score(item, q) }))
    .filter((x): x is { item: SearchItem; s: number } => x.s !== null)
    .sort((a, b) => a.s - b.s || ORDER[a.item.kind] - ORDER[b.item.kind] || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map((x) => x.item);
}

export const SEARCH_TEXT = {
  vi: {
    title: "Tìm kiếm",
    description: "Tìm đội bóng, giải đấu, bài viết, chuỗi số tài chính và thuật ngữ trên Sports Finance Radar.",
    label: "Tìm đội, giải, bài viết, chuỗi số, thuật ngữ",
    placeholder: "Ví dụ: Arsenal, MU, sân nhà, tỉ giá",
    hint: "Gõ ít nhất hai chữ. Không cần gõ dấu. Việc tìm chạy ngay trên máy của bạn.",
    none: "Không tìm thấy mục nào khớp.",
    loading: "Đang tải danh sách tìm kiếm…",
    failed: "Chưa tải được danh sách tìm kiếm.",
    retry: "Thử lại",
    count: (n: number) => `${n} kết quả`,
    kind: { league: "Giải đấu", team: "Đội bóng", term: "Thuật ngữ", series: "Tài chính", article: "Bài viết", knowledge: "Kiến thức" },
    leagues: "Tất cả giải đấu",
    more: "Xem thêm",
    nav: { home: "Trang chủ", news: "Tin tức", search: "Tìm", index: "Index", finance: "Tài chính", score: "Bảng điểm", label: "Điều hướng chính" },
  },
  en: {
    title: "Search",
    description: "Find teams, competitions, articles, finance series and glossary terms on Sports Finance Radar.",
    label: "Search teams, competitions, articles, series, terms",
    placeholder: "For example: Arsenal, Spurs, home advantage, exchange rate",
    hint: "Type at least two letters. The search runs on your own device.",
    none: "Nothing matches.",
    loading: "Loading the search list…",
    failed: "The search list did not load.",
    retry: "Try again",
    count: (n: number) => `${n} result${n === 1 ? "" : "s"}`,
    kind: { league: "Competition", team: "Team", term: "Glossary", series: "Finance", article: "Article", knowledge: "Knowledge" },
    leagues: "All competitions",
    more: "More",
    nav: { home: "Home", news: "News", search: "Search", index: "Index", finance: "Finance", score: "Scoreboard", label: "Main navigation" },
  },
} as const;
