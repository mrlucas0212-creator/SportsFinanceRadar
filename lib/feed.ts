import { articlePath, type ArticleSummary } from "./article-view.ts";
import type { Locale } from "./i18n.ts";
import { escapeXml } from "./text.ts";

/** Nguồn tin RSS và sitemap tin: hàm thuần dựng XML từ danh sách bài đã đăng. */
type Site = { name: string; url: string };
export type FeedItem = { title: string; link: string; summary: string; published_at: string };

export const feedPath = (locale: Locale) => (locale === "vi" ? "/rss.xml" : "/rss.en.xml");
export const articleItems = (articles: ArticleSummary[], site: Site): FeedItem[] =>
  articles.map((a) => ({ title: a.title, link: `${site.url}${articlePath(a.lang, a.slug)}`, summary: a.summary, published_at: a.published_at }));

export function rssXml(locale: Locale, site: Site, description: string, items: FeedItem[]): string {
  const body = items.map((i) => `<item><title>${escapeXml(i.title)}</title><link>${i.link}</link><guid>${i.link}</guid><description>${escapeXml(i.summary)}</description><pubDate>${new Date(i.published_at).toUTCString()}</pubDate></item>`).join("");
  const self = `${site.url}${feedPath(locale)}`;
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${escapeXml(site.name)}</title><link>${site.url}/${locale}</link><atom:link href="${self}" rel="self" type="application/rss+xml"/><description>${escapeXml(description)}</description><language>${locale}</language>${body}</channel></rss>`;
}

/** Sitemap tin theo chuẩn của Google News: chỉ bài đăng trong hai ngày gần nhất, bỏ bài không cho lập chỉ mục. */
export function newsSitemapXml(site: Site, articles: ArticleSummary[], now: Date): string {
  const fresh = articles.filter((a) => !a.noindex && now.getTime() - Date.parse(a.published_at) <= 2 * 86_400_000 && Date.parse(a.published_at) <= now.getTime());
  const urls = fresh.map((a) => `<url><loc>${site.url}${articlePath(a.lang, a.slug)}</loc><news:news><news:publication><news:name>${escapeXml(site.name)}</news:name><news:language>${a.lang}</news:language></news:publication><news:publication_date>${new Date(a.published_at).toISOString()}</news:publication_date><news:title>${escapeXml(a.title)}</news:title></news:news></url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${urls}</urlset>`;
}
