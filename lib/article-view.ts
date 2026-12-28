import { DEFAULT_LOCALE, type Locale } from "./i18n.ts";
import type { ArticleBody, Layer } from "./article-check.ts";
import type { ImageFigure } from "./rich.ts";

/** Trang bài viết công khai: đường dẫn, chữ, và dữ liệu có cấu trúc. Hàm thuần. */
export type Author = { slug: string; name: string; bio_vi: string; bio_en: string };
export type ArticleSummary = { lang: Locale; kind: Kind; slug: string; title: string; summary: string; published_at: string; updated_at: string; noindex: boolean; author: Author };
/** Bài gắn với giải, đội, trận nào (để dẫn về trang của chúng). */
export type ArticleLinks = { competition: { slug_en: string; name_vi: string; name_en: string } | null; team: { id?: number; slug_en: string; name_en: string } | null; match: { id: number; slug_vi: string; slug_en: string; home: string; away: string } | null };
export type Article = ArticleSummary & { links: ArticleLinks } & { body: ArticleBody; sources: { name: string; url: string }[]; seo_title: string; seo_description: string; /** Đường dẫn của bản viết bằng ngôn ngữ kia, nếu đã đăng. */ twin_slug: string | null; /** Đính chính công khai, mới nhất trước. */ corrections: Correction[]; /** Câu ghi nguồn của các số tự cập nhật trong bài. */ notices?: string[] };
export type Correction = { note: string; made_at: string };
/** Bài trong danh sách tin: kèm trận và giải đã gắn. */
export type NewsItem = ArticleSummary & { match_id: number | null; league: string | null; /** Ảnh bìa, đã kiểm dạng. */ cover: ImageFigure | null };
export type Kind = "preview" | "recap" | "analysis" | "explainer" | "finance";

const ROOT: Record<Locale, string> = { vi: "/vi/tin-tuc", en: "/en/news" };
const AUTHORS: Record<Locale, string> = { vi: "/vi/tac-gia", en: "/en/authors" };
export const articlePath = (locale: Locale, slug?: string) => (slug ? `${ROOT[locale]}/${slug}` : ROOT[locale]);
export const authorPath = (locale: Locale, slug: string) => `${AUTHORS[locale]}/${slug}`;
/** Tác giả tập thể: ghi là tổ chức trong dữ liệu có cấu trúc, không giả làm một người. */
export const DESK = "ban-bien-tap";

const both = (path: (l: Locale) => string) => ({ vi: path("vi"), en: path("en"), "x-default": path(DEFAULT_LOCALE) });
export const listAlternates = (locale: Locale) => ({ canonical: articlePath(locale), languages: both((l) => articlePath(l)) });
export const authorAlternates = (locale: Locale, slug: string) => ({ canonical: authorPath(locale, slug), languages: both((l) => authorPath(l, slug)) });
/** Bài chỉ có một ngôn ngữ thì không khai bản kia. */
export function articleAlternates(a: Pick<Article, "lang" | "slug" | "twin_slug">) {
  const other: Locale = a.lang === "vi" ? "en" : "vi";
  const canonical = articlePath(a.lang, a.slug);
  if (!a.twin_slug) return { canonical };
  const paths = { [a.lang]: canonical, [other]: articlePath(other, a.twin_slug) } as Record<Locale, string>;
  return { canonical, languages: { ...paths, "x-default": paths[DEFAULT_LOCALE] } };
}

export const ARTICLE_TEXT = {
  vi: {
    title: "Tin tức",
    description: "Nhận định, tường thuật và phân tích của Sports Finance Radar, viết từ số liệu trên trang và được kiểm từng con số trước khi đăng.",
    empty: "Chưa có bài nào.",
    all: "Tất cả tin",
    kind: { preview: "Nhận định trước trận", recap: "Tường thuật sau trận", analysis: "Phân tích", explainer: "Giải thích", finance: "Tài chính" },
    layer: { data: "Số liệu", model: "Radar AI", mystic: "Huyền học" },
    mysticNote: "Cho vui. Phần này không phải số liệu và không phải lời khuyên.",
    by: "Tác giả",
    machine: "Bài do máy soạn từ số liệu của trang và qua bộ kiểm tự động trước khi đăng. Mọi con số trong bài đều được so với số trên trang.",
    published: "Đăng",
    updated: "Cập nhật",
    corrections: "Đính chính",
    answer: "Trả lời ngắn",
    facts: "Số liệu chính",
    live: ["Một số con số trong bài tự cập nhật khi nguồn có số mới.", "Xem ngày của từng số"],
    liveRow: "Tự cập nhật. Số của",
    fact: "Dữ kiện",
    value: "Giá trị",
    faq: "Hỏi đáp",
    sources: "Nguồn",
    related: "Liên quan",
    about: (name: string) => `Bài viết về ${name}`,
    aboutMatch: "Bài viết về trận này",
    home: "Trang chủ",
    articlesBy: (name: string) => `Bài của ${name}`,
    authorDescription: (name: string) => `Hồ sơ tác giả ${name} và các bài đã đăng trên Sports Finance Radar.`,
    disclaimer: "Xác suất trong bài để hiểu trận đấu, không phải lời khuyên cá cược hay đầu tư.",
    financeDisclaimer: "Bài viết để hiểu số liệu, không phải khuyến nghị đầu tư. Xác suất không phải lời hứa.",
  },
  en: {
    title: "News",
    description: "Previews, recaps and analysis from Sports Finance Radar, written from the figures on the site, with every number checked before publication.",
    empty: "No articles yet.",
    all: "All news",
    kind: { preview: "Match preview", recap: "Match recap", analysis: "Analysis", explainer: "Explainer", finance: "Finance" },
    layer: { data: "Data", model: "Radar AI", mystic: "Mystic" },
    mysticNote: "Just for fun. This section is not data and not advice.",
    by: "By",
    machine: "Drafted by software from this site's data and passed through automatic checks before publication. Every figure is compared with the numbers on this site.",
    published: "Published",
    updated: "Updated",
    corrections: "Corrections",
    answer: "Short answer",
    facts: "Key figures",
    live: ["Some figures here update when the source publishes new ones.", "See the date of each figure"],
    liveRow: "Updates automatically. Figure for",
    fact: "Fact",
    value: "Value",
    faq: "Questions and answers",
    sources: "Sources",
    related: "Related",
    about: (name: string) => `Articles about ${name}`,
    aboutMatch: "Articles about this match",
    home: "Home",
    articlesBy: (name: string) => `Articles by ${name}`,
    authorDescription: (name: string) => `Author profile of ${name} and their articles on Sports Finance Radar.`,
    disclaimer: "Probabilities here are for understanding the match, not betting or investment advice.",
    financeDisclaimer: "Written to help you read the figures, not as investment advice. A probability is not a promise.",
  },
} as const;

export const layerOrder: Layer[] = ["data", "model", "mystic"];

export function formatDay(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
}

/**
 * Bài nhận định ghi số lúc viết, còn bảng xếp hạng của trang chạy tiếp khi đội khác đá: nói rõ số tính đến lúc nào. Giờ viết theo múi giờ
 * mà bài của ngôn ngữ đó dùng (Việt Nam, UTC). Bài đã sửa sau khi đăng thì không biết từng số lấy lúc nào, nên không ghi một giờ cụ thể.
 */
export function figuresAsOf(a: Pick<Article, "lang" | "kind" | "links" | "published_at" | "updated_at">): string | null {
  if (a.kind !== "preview" || !a.links.match) return null;
  const vi = a.lang === "vi", edited = Date.parse(a.updated_at) > Date.parse(a.published_at);
  const move = vi ? "Thứ hạng có thể đổi khi các đội khác đá thêm." : "League positions can change as other teams play.";
  if (edited) return `${vi ? "Số liệu tính đến lúc bài được đăng hoặc cập nhật gần nhất." : "Figures as of publication or the latest update."} ${move}`;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: vi ? "Asia/Ho_Chi_Minh" : "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23", day: "numeric", month: vi ? "numeric" : "long", year: "numeric" }).formatToParts(new Date(a.published_at));
  const p = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)!.value, time = `${p("hour")}:${p("minute")}`;
  return vi ? `Số liệu tính đến ${time} ngày ${Number(p("day"))}/${Number(p("month"))}/${p("year")} (giờ Việt Nam). ${move}` : `Figures as of ${time} UTC on ${p("day")} ${p("month")} ${p("year")}. ${move}`;
}

/** Dữ liệu có cấu trúc của một bài: bài báo, đường dẫn phân cấp và hỏi đáp (khi có). */
export function articleLd(a: Article, site: { name: string; url: string }, image: string | { url: string; w: number; h: number; alt: string; credit: string; licence: string } | null = null) {
  const text = ARTICLE_TEXT[a.lang];
  const url = `${site.url}${articlePath(a.lang, a.slug)}`;
  const publisher = { "@type": "Organization", name: site.name, url: site.url };
  const author = a.author.slug === DESK ? { "@type": "Organization", name: a.author.name, url: `${site.url}${authorPath(a.lang, a.author.slug)}` } : { "@type": "Person", name: a.author.name, url: `${site.url}${authorPath(a.lang, a.author.slug)}` };
  const graph: object[] = [
    {
      "@type": a.kind === "explainer" ? "Article" : "NewsArticle", headline: a.title, description: a.summary, inLanguage: a.lang, datePublished: a.published_at, dateModified: a.updated_at, author, publisher, mainEntityOfPage: url,
      ...(typeof image === "string" && { image: [`${site.url}${image}`] }),
      ...(image !== null && typeof image === "object" && { image: [{ "@type": "ImageObject", url: image.url, width: image.w, height: image.h, caption: image.alt, creditText: image.credit, ...(image.licence && { license: image.licence }) }] }),
      ...(a.sources.length > 0 && { citation: a.sources.map((s) => ({ "@type": "CreativeWork", name: s.name, url: s.url })) }),
      ...(a.corrections.length > 0 && { correction: a.corrections.map((c) => ({ "@type": "CorrectionComment", text: c.note, datePublished: c.made_at })) }),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: text.home, item: `${site.url}/${a.lang}` },
        { "@type": "ListItem", position: 2, name: text.title, item: `${site.url}${articlePath(a.lang)}` },
        { "@type": "ListItem", position: 3, name: a.title, item: url },
      ],
    },
  ];
  if (a.body.faq.length > 0) graph.push({ "@type": "FAQPage", mainEntity: a.body.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
  return { "@context": "https://schema.org", "@graph": graph };
}
