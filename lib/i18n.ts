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
  homeTitle: "Thể thao và tài chính bằng con số",
  latest: "Tin mới nhất",
  categories: "Chuyên mục",
  language: "Ngôn ngữ",
  theme: "Đổi giao diện sáng hoặc tối",
  sampleNotice: "Đang hiện bài mẫu: chưa nối Supabase.",
  notFound: "Không tìm thấy trang",
  backHome: "Về trang chủ",
  finance: {
    title: "Tài chính",
    metaTitle: "Lãi suất, lạm phát, tỷ giá: số mới nhất",
    seriesTitle: (name: string) => `${name}: mới nhất và lịch sử`,
    articles: "Nhận định",
    intro: "Con số mới nhất từ nguồn chính thức, kèm ngày và nơi công bố.",
    empty: "Chưa có chỉ số nào được mở.",
    sample: "Số liệu mẫu để xem giao diện, không phải số thật.",
    snapshot: "Bản xem thử, số liệu chụp lại một lần.",
    since: "so với",
    unchanged: "không đổi",
    points: "điểm %",
    table: "Xem bảng số liệu",
    period: "Kỳ",
    value: "Giá trị",
    source: "Nguồn",
    terms: "điều khoản của nguồn",
    fetched: "Lấy về lúc",
    computed: "Mức thay đổi do Sports Finance Radar tính từ chỉ số gốc của nguồn.",
    derived: "Chỉ số này do Sports Finance Radar tự tính từ số liệu của các nguồn trên; các nguồn đó không công bố và không chịu trách nhiệm về nó.",
    gap: "Đoạn đứt là kỳ không có số.",
    disclaimer: "Thông tin tham khảo, không phải khuyến nghị đầu tư.",
    chartHelp: "Dùng phím mũi tên trái, phải để xem từng kỳ.",
  },
};

/** Chữ giao diện. Mỗi ngôn ngữ được viết riêng; thiếu khoá nào thì TypeScript báo lỗi. */
const DICTIONARY: Record<Locale, typeof vi> = {
  vi,
  en: {
    ogLocale: "en_US",
    tagline: "Sports and finance, by the numbers",
    description: "News, data and analysis on sports and finance, drawn from multiple sources.",
    homeTitle: "Sports and finance, by the numbers",
    latest: "Latest stories",
    categories: "Categories",
    language: "Language",
    theme: "Switch between light and dark",
    sampleNotice: "Showing sample content: no database connected.",
    notFound: "Page not found",
    backHome: "Back to home",
    finance: {
      title: "Finance",
      metaTitle: "Interest rates, inflation and exchange rates",
      seriesTitle: (name: string) => `${name}: latest and history`,
      articles: "Commentary",
      intro: "The latest figures from official sources, with dates and who published them.",
      empty: "No indicators are open yet.",
      sample: "Sample figures to preview the layout. These are not real.",
      snapshot: "Preview: figures captured once, not updating.",
      since: "since",
      unchanged: "unchanged",
      points: "pp",
      table: "View the data table",
      period: "Period",
      value: "Value",
      source: "Source",
      terms: "source terms",
      fetched: "Retrieved",
      computed: "Year-on-year change calculated by Sports Finance Radar from the source's index.",
      derived: "This figure is calculated by Sports Finance Radar from the sources above; they do not publish it and are not responsible for it.",
      gap: "Breaks in the line are periods with no figure.",
      disclaimer: "For information only. Not investment advice.",
      chartHelp: "Use the left and right arrow keys to step through periods.",
    },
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
