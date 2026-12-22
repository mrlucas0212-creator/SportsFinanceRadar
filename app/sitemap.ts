import type { MetadataRoute } from "next";
import { athletePath } from "@/lib/athlete-text";
import { fanPath } from "@/lib/fan-text";
import { LOCALES } from "@/lib/i18n";
import { financeAlternates, financePath } from "@/lib/indicator-view";
import { getIndicators } from "@/lib/indicators";
import { getCategories, getPosts } from "@/lib/posts";
import { ATHLETES } from "@/packages/mystic/sports/athletes";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Supabase trả tối đa 1.000 dòng mỗi lượt; vượt số này thì cần chia trang sitemap.
  const [categories, posts, indicators] = await Promise.all([getCategories(), getPosts({ limit: 1000 }), getIndicators()]);
  return [
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}/${l}`,
      alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}/${x}`])) },
    })),
    ...LOCALES.flatMap((l) =>
      [undefined, ...indicators.map((x) => x.indicator)].map((i) => ({
        url: `${SITE_URL}${financePath(l, i)}`,
        alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}${financeAlternates(x, i).canonical}`])) },
      })),
    ),
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}${fanPath(l)}`,
      alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}${fanPath(x)}`])) },
    })),
    ...LOCALES.flatMap((l) =>
      [undefined, ...ATHLETES].map((a) => ({
        url: `${SITE_URL}${athletePath(l, a)}`,
        alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}${athletePath(x, a)}`])) },
      })),
    ),
    ...categories.map((c) => ({ url: `${SITE_URL}/vi/chuyen-muc/${c.slug}` })),
    ...posts.map((p) => ({ url: `${SITE_URL}/vi/bai-viet/${p.slug}`, lastModified: p.updated_at })),
  ];
}
