export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

const vi = {
  ogLocale: "vi_VN",
  tagline: "Thể thao và tài chính bằng con số",
  description: "Tin tức, số liệu và phân tích thể thao, tài chính từ nhiều nguồn.",
  homeTitle: "Tin mới nhất",
  categories: "Chuyên mục",
  language: "Ngôn ngữ",
  sampleNotice: "Đang hiện bài mẫu: chưa nối Supabase.",
  notFound: "Không tìm thấy trang",
  backHome: "Về trang chủ",
};

/** Chữ giao diện. Mỗi ngôn ngữ được viết riêng; thiếu khoá nào thì TypeScript báo lỗi. */
const DICTIONARY: Record<Locale, typeof vi> = {
  vi,
  en: {
    ogLocale: "en_US",
    tagline: "Sports and finance, by the numbers",
    description: "News, data and analysis on sports and finance, drawn from multiple sources.",
    homeTitle: "English coverage is on its way",
    categories: "Categories",
    language: "Language",
    sampleNotice: "Showing sample content: no database connected.",
    notFound: "Page not found",
    backHome: "Back to home",
  },
};

export function t(locale: Locale) {
  return DICTIONARY[locale];
}

/** canonical + hreflang cho trang có đủ mọi ngôn ngữ ở cùng đường dẫn (path bắt đầu bằng "/" hoặc rỗng). */
export function localizedAlternates(locale: Locale, path = "") {
  return {
    canonical: `/${locale}${path}`,
    languages: {
      ...Object.fromEntries(LOCALES.map((l) => [l, `/${l}${path}`])),
      "x-default": `/${DEFAULT_LOCALE}${path}`,
    },
  };
}
