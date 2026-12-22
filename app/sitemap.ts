import type { MetadataRoute } from "next";
import { getCategories, getPosts } from "@/lib/posts";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Supabase trả tối đa 1.000 dòng mỗi lượt; vượt số này thì cần chia trang sitemap.
  const [categories, posts] = await Promise.all([getCategories(), getPosts({ limit: 1000 })]);
  return [
    { url: SITE_URL },
    ...categories.map((c) => ({ url: `${SITE_URL}/chuyen-muc/${c.slug}` })),
    ...posts.map((p) => ({ url: `${SITE_URL}/bai-viet/${p.slug}`, lastModified: p.updated_at })),
  ];
}
