import "server-only";
import { db, fail } from "./db";
import type { Locale } from "./i18n";
import type { KbEntry } from "./kb-view";
import { remember } from "./remember";

/**
 * Mục kho tri thức đã đăng, đọc bằng quyền của người đọc ẩn danh: RLS chỉ trả mục `published` và `public`.
 * Nhớ một phút: mục vừa đăng hay vừa gỡ có hiệu lực trên trang sau tối đa một phút.
 */
const load = remember(60_000, async (locale: string): Promise<KbEntry[]> => {
  if (!db) return [];
  const { data, error } = await db
    .from("kb_entries")
    .select("slug,twin_slug,lang,kind,title,body,tags,confidence,locator,updated_at,valid_from,valid_to,source:kb_sources(title,authors,year,url,kind)")
    .eq("lang", locale).eq("status", "published").eq("public", true).order("updated_at", { ascending: false }).limit(500)
    .overrideTypes<KbEntry[], { merge: false }>();
  if (error) fail("kho tri thức công khai", error.message);
  return data;
});

export const getKnowledge = (locale: Locale): Promise<KbEntry[]> => load(locale);
