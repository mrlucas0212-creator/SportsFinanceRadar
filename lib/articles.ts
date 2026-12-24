import "server-only";
import { cache } from "react";
import type { Article, ArticleSummary, Author } from "./article-view";
import { db, fail } from "./db";
import type { Locale } from "./i18n";

/** Bài đã đăng, đọc bằng quyền của người đọc ẩn danh: RLS chỉ trả bài đã đăng và đã tới giờ. */
const SUMMARY = "lang,kind,slug,title,summary,published_at,updated_at,noindex,author:authors!inner(slug,name,bio_vi,bio_en)";

export const getArticles = cache(async (locale: Locale, limit = 30, author?: string): Promise<ArticleSummary[]> => {
  if (!db) return [];
  let query = db.from("articles").select(SUMMARY).eq("lang", locale).eq("status", "published").order("published_at", { ascending: false }).limit(limit);
  if (author) query = query.eq("authors.slug", author);
  const { data, error } = await query.overrideTypes<ArticleSummary[], { merge: false }>();
  if (error) fail("danh sách bài viết", error.message);
  return data;
});

export const getArticle = cache(async (locale: Locale, slug: string): Promise<Article | null> => {
  if (!db) return null;
  type Row = Omit<Article, "twin_slug"> & { translation_group: string };
  const { data, error } = await db.from("articles").select(`${SUMMARY},translation_group,body,sources,seo_title,seo_description`).eq("lang", locale).eq("slug", slug).eq("status", "published").maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) fail("bài viết", error.message);
  if (!data) return null;
  const twin = await db.from("articles").select("slug").eq("translation_group", data.translation_group).neq("lang", locale).eq("status", "published").maybeSingle();
  if (twin.error) fail("bản ngôn ngữ kia của bài", twin.error.message);
  return { ...data, twin_slug: twin.data?.slug ?? null };
});

export const getAuthor = cache(async (slug: string): Promise<Author | null> => {
  if (!db) return null;
  const { data, error } = await db.from("authors").select("slug,name,bio_vi,bio_en").eq("slug", slug).maybeSingle();
  if (error) fail("tác giả", error.message);
  return data;
});

export const getAuthors = cache(async (): Promise<Author[]> => {
  if (!db) return [];
  const { data, error } = await db.from("authors").select("slug,name,bio_vi,bio_en").order("id");
  if (error) fail("danh sách tác giả", error.message);
  return data;
});
