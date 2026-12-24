import { getArticles } from "@/lib/articles";
import { articleItems, rssXml } from "@/lib/feed";
import { t } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function GET() {
  const site = { name: SITE_NAME, url: SITE_URL };
  const xml = rssXml("en", site, t("en").description, articleItems(await getArticles("en", 30), site));
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
