import type { MetadataRoute } from "next";
import { isIndexable } from "@/lib/posts";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexable) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/vi/quan-tri", "/goi-y-du-kien", "/ti-so-mon/", "/kiem-bai.json"] }, sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/news-sitemap.xml`] };
}
