import { getPosts } from "@/lib/posts";
import { getArticles } from "@/lib/articles";
import { articleItems, rssXml } from "@/lib/feed";
import { t } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// Đọc theo lượt xem để bài vừa đăng có ngay trong nguồn tin; trình đọc tin được phép giữ bản cũ 5 phút.
export const dynamic = "force-dynamic";

export async function GET() {
  const site = { name: SITE_NAME, url: SITE_URL };
  const old = (await getPosts()).map((p) => ({ title: p.title, link: `${SITE_URL}/vi/bai-viet/${p.slug}`, summary: p.excerpt, published_at: p.published_at }));
  const xml = rssXml("vi", site, t("vi").description, [...articleItems(await getArticles("vi", 30), site), ...old]);
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
