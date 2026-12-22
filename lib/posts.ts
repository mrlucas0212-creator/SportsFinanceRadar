import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { SAMPLE_CATEGORIES, SAMPLE_POSTS } from "./sample";
import type { Category, Post, PostSummary } from "./types";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (Boolean(url) !== Boolean(key)) throw new Error("Cần đặt cả SUPABASE_URL và SUPABASE_ANON_KEY, hoặc bỏ trống cả hai.");

const db = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

/** true = đang chạy bằng bài mẫu (chưa nối Supabase). */
export const isSample = db === null;

/** Môi trường thử luôn chặn Google; chỉ mở khi có dữ liệu thật và đặt SITE_INDEXABLE=true. */
export const isIndexable = !isSample && process.env.SITE_INDEXABLE === "true";

const SUMMARY =
  "slug,title,excerpt,cover_url,cover_alt,author,published_at,updated_at,category:categories!inner(slug,name,description)";

function fail(what: string, message: string): never {
  // Ném lỗi để trang trả 5xx (hoặc giữ bản cache cũ), không hiện nhầm "chưa có bài".
  throw new Error(`Supabase: không đọc được ${what}: ${message}`);
}

export const getCategories = cache(async (): Promise<Category[]> => {
  if (!db) return SAMPLE_CATEGORIES;
  const { data, error } = await db.from("categories").select("slug,name,description").order("position");
  if (error) fail("chuyên mục", error.message);
  return data;
});

export async function getPosts(options: { category?: string; limit?: number } = {}): Promise<PostSummary[]> {
  const { category, limit = 24 } = options;
  if (!db) return SAMPLE_POSTS.filter((p) => !category || p.category.slug === category).slice(0, limit);
  let query = db.from("posts").select(SUMMARY).order("published_at", { ascending: false }).limit(limit);
  if (category) query = query.eq("categories.slug", category);
  const { data, error } = await query.overrideTypes<PostSummary[], { merge: false }>();
  if (error) fail("danh sách bài", error.message);
  return data;
}

export const getPost = cache(async (slug: string): Promise<Post | null> => {
  if (!db) return SAMPLE_POSTS.find((p) => p.slug === slug) ?? null;
  const { data, error } = await db
    .from("posts")
    .select(`${SUMMARY},body`)
    .eq("slug", slug)
    .maybeSingle()
    .overrideTypes<Post, { merge: false }>();
  if (error) fail("bài viết", error.message);
  return data;
});
