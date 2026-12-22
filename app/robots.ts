import type { MetadataRoute } from "next";
import { isSample } from "@/lib/posts";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  if (isSample) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
