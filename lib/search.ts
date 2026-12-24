import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";

/** Tìm kiếm chạy trong trình duyệt trên một danh sách nhỏ dựng sẵn; không gửi từ khoá về máy chủ. Hàm thuần. */
export type SearchKind = "league" | "team" | "term" | "series";
export type SearchItem = { kind: SearchKind; name: string; /** Tên gọi khác: mã ba chữ, tên ngắn. */ alias?: string; /** Dòng phụ: giải của đội, nhóm thuật ngữ. */ sub?: string; href: string; crest?: string | null; code?: string | null };

const PATHS: Record<Locale, string> = { vi: "/vi/tim-kiem", en: "/en/search" };
export const searchPath = (locale: Locale) => PATHS[locale];
export const searchAlternates = (locale: Locale) => ({
  canonical: PATHS[locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[l]])), "x-default": PATHS[DEFAULT_LOCALE] },
});

/** Bỏ dấu và viết thường, để "bao dao nha" tìm ra "Bồ Đào Nha". */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();

/** Điểm khớp: 0 là trùng hẳn, 1 bắt đầu bằng, 2 một từ bắt đầu bằng, 3 chứa; null là không khớp. Tên gọi khác xếp sau tên chính một bậc. */
function score(item: SearchItem, q: string): number | null {
  const rank = (text: string) => {
    const t = fold(text);
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (t.split(/[\s\-–.]+/).some((w) => w.startsWith(q))) return 2;
    return t.includes(q) ? 3 : null;
  };
  const byName = rank(item.name);
  const byAlias = item.alias ? rank(item.alias) : null;
  if (byName === null && byAlias === null) return null;
  return Math.min(byName ?? 9, byAlias === null ? 9 : byAlias + 1);
}

const ORDER: Record<SearchKind, number> = { league: 0, team: 1, series: 2, term: 3 };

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
    description: "Tìm đội bóng, giải đấu, chuỗi số tài chính và thuật ngữ trên Sports Finance Radar.",
    label: "Tìm đội, giải, chuỗi số, thuật ngữ",
    placeholder: "Ví dụ: Arsenal, La Liga, tỉ giá",
    hint: "Gõ ít nhất hai chữ. Không cần gõ dấu. Việc tìm chạy ngay trên máy của bạn.",
    none: "Không tìm thấy mục nào khớp.",
    count: (n: number) => `${n} kết quả`,
    kind: { league: "Giải đấu", team: "Đội bóng", term: "Thuật ngữ", series: "Tài chính" },
    leagues: "Tất cả giải đấu",
    more: "Xem thêm",
    nav: { home: "Trang chủ", news: "Tin tức", search: "Tìm", index: "Index", finance: "Tài chính", score: "Bảng điểm", label: "Điều hướng chính" },
  },
  en: {
    title: "Search",
    description: "Find teams, competitions, finance series and glossary terms on Sports Finance Radar.",
    label: "Search teams, competitions, series, terms",
    placeholder: "For example: Arsenal, La Liga, exchange rate",
    hint: "Type at least two letters. The search runs on your own device.",
    none: "Nothing matches.",
    count: (n: number) => `${n} result${n === 1 ? "" : "s"}`,
    kind: { league: "Competition", team: "Team", term: "Glossary", series: "Finance" },
    leagues: "All competitions",
    more: "More",
    nav: { home: "Home", news: "News", search: "Search", index: "Index", finance: "Finance", score: "Scoreboard", label: "Main navigation" },
  },
} as const;
