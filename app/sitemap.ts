import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/i18n";
import { getCategories, getPosts } from "@/lib/posts";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Supabase trả tối đa 1.000 dòng mỗi lượt; vượt số này thì cần chia trang sitemap.
  const [categories, posts] = await Promise.all([getCategories(), getPosts({ limit: 1000 })]);
  return [
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}/${l}`,
      alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}/${x}`])) },
    })),
    ...categories.map((c) => ({ url: `${SITE_URL}/vi/chuyen-muc/${c.slug}` })),
    ...posts.map((p) => ({ url: `${SITE_URL}/vi/bai-viet/${p.slug}`, lastModified: p.updated_at })),
  ];
}
