import { getPosts } from "@/lib/posts";
import { t } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { escapeXml } from "@/lib/text";

export const dynamic = "force-static";
export const revalidate = 300;

export async function GET() {
  const items = (await getPosts()).map((p) => {
    const link = `${SITE_URL}/vi/bai-viet/${p.slug}`;
    return `<item><title>${escapeXml(p.title)}</title><link>${link}</link><guid>${link}</guid><description>${escapeXml(p.excerpt)}</description><pubDate>${new Date(p.published_at).toUTCString()}</pubDate></item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escapeXml(SITE_NAME)}</title><link>${SITE_URL}/vi</link><description>${escapeXml(t("vi").description)}</description><language>vi</language>${items.join("")}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
