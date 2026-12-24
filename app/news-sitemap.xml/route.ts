import { getArticles } from "@/lib/articles";
import { newsSitemapXml } from "@/lib/feed";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// Sitemap tin cho máy tìm kiếm: bài của hai ngày gần nhất, cả hai ngôn ngữ. Đọc theo lượt xem để bài mới có ngay.
export const dynamic = "force-dynamic";

export async function GET() {
  const articles = [...(await getArticles("vi", 50)), ...(await getArticles("en", 50))];
  return new Response(newsSitemapXml({ name: SITE_NAME, url: SITE_URL }, articles, new Date()), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
