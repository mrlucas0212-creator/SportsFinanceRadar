export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

const vi = {
  ogLocale: "vi_VN",
  tagline: "Tin tức thể thao",
  description: "Tin tức và blog thể thao: bóng đá, bóng rổ, quần vợt, chạy bộ.",
  homeTitle: "Tin tức thể thao mới nhất",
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
    tagline: "Sports data and analysis",
    description: "Sports data and analysis, with a focus on football in Vietnam and Southeast Asia.",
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
