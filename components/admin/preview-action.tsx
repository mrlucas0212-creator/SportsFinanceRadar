"use server";

import { createClient } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { ArticleView } from "@/components/Articles";
import { bodyOf, sourcesOf, type Draft } from "@/lib/admin/article";
import type { Article, Author } from "@/lib/article-view";
import { withLiveNumbers } from "@/lib/live-source";
import { getMatchFaces } from "@/lib/match-faces";

/**
 * Vẽ bản đang soạn bằng đúng khung của trang bài thật, kể cả phần chưa lưu. Không ghi gì vào cơ sở dữ liệu.
 * Hàm máy chủ gọi được từ bất kỳ đâu trên mạng, nên tự kiểm người gọi: mã phiên phải thuộc một người đang ở trong ban biên tập.
 */
export async function previewArticle(token: string, d: Draft): Promise<{ node: ReactNode } | { error: string }> {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key || typeof token !== "string" || token === "") return { error: "Cần đăng nhập lại để xem trước." };
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: role, error } = await db.rpc("staff_role");
  if (error || !role) return { error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi xem trước." };
  if (d.lang !== "vi" && d.lang !== "en") return { error: "Ngôn ngữ không hợp lệ." };
  const one = async <T,>(table: string, columns: string, id: number | null): Promise<T | null> => (id === null ? null : ((await db.from(table).select(columns).eq("id", id).maybeSingle()).data as T | null));
  const [author, competition, team, { faces }, live] = await Promise.all([
    one<Author>("authors", "slug,name,bio_vi,bio_en", d.author_id), one<NonNullable<Article["links"]["competition"]>>("competitions", "slug_en,name_vi,name_en", d.competition_id),
    one<NonNullable<Article["links"]["team"]>>("teams", "id,slug_en,name_en", d.team_id), getMatchFaces([d.match_id]), withLiveNumbers(d.kind, d.lang, bodyOf(d)),
  ]);
  const face = d.match_id === null ? undefined : faces.get(d.match_id);
  const now = new Date().toISOString();
  const article: Article = {
    lang: d.lang, kind: d.kind, slug: d.slug, title: d.title || "(Chưa có tiêu đề)", summary: d.summary, published_at: now, updated_at: now, noindex: d.noindex,
    author: author ?? { slug: "ban-bien-tap", name: "(Chưa chọn tác giả)", bio_vi: "", bio_en: "" }, ...live, sources: sourcesOf(d.sources).sources, seo_title: d.seo_title, seo_description: d.seo_description, twin_slug: null, corrections: [],
    links: { competition, team, match: face ? { id: face.match.id, slug_vi: face.match.slug_vi, slug_en: face.match.slug_en, home: face.home.short_name, away: face.away.short_name } : null },
  };
  return { node: <ArticleView article={article} preview /> };
}
