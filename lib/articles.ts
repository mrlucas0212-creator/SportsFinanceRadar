import "server-only";
import { cache } from "react";
import type { Article, ArticleLinks, ArticleSummary, Author, NewsItem } from "./article-view";
import { db, fail } from "./db";
import type { Locale } from "./i18n";

/** Bài đã đăng, đọc bằng quyền của người đọc ẩn danh: RLS chỉ trả bài đã đăng và đã tới giờ. */
const SUMMARY = "lang,kind,slug,title,summary,published_at,updated_at,noindex,author:authors!inner(slug,name,bio_vi,bio_en)";

export const getArticles = cache(async (locale: Locale, limit = 30, author?: string): Promise<NewsItem[]> => {
  if (!db) return [];
  let query = db.from("articles").select(`${SUMMARY},match_id,competition:competitions(slug_en)`).eq("lang", locale).eq("status", "published").order("published_at", { ascending: false }).limit(limit);
  if (author) query = query.eq("authors.slug", author);
  const { data, error } = await query.overrideTypes<(ArticleSummary & { match_id: number | null; competition: { slug_en: string } | null })[], { merge: false }>();
  if (error) fail("danh sách bài viết", error.message);
  return data.map(({ competition, match_id, ...a }) => ({ ...a, match_id: match_id === null ? null : Number(match_id), league: competition?.slug_en ?? null }));
});

export const getArticle = cache(async (locale: Locale, slug: string): Promise<Article | null> => {
  if (!db) return null;
  type Row = Omit<Article, "twin_slug" | "links"> & { translation_group: string; competition: ArticleLinks["competition"]; team: ArticleLinks["team"]; match_id: number | null };
  const { data, error } = await db.from("articles").select(`${SUMMARY},translation_group,body,sources,seo_title,seo_description,competition:competitions(slug_en,name_vi,name_en),team:teams(slug_en,name_en),match_id`).eq("lang", locale).eq("slug", slug).eq("status", "published").maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) fail("bài viết", error.message);
  if (!data) return null;
  const twin = await db.from("articles").select("slug").eq("translation_group", data.translation_group).neq("lang", locale).eq("status", "published").maybeSingle();
  if (twin.error) fail("bản ngôn ngữ kia của bài", twin.error.message);
  // Trận có hai khoá ngoại tới bảng đội, nên đọc riêng thay vì nhúng.
  let match: ArticleLinks["match"] = null;
  if (data.match_id !== null) {
    const m = await db.from("matches").select("slug_vi,slug_en,home_team_id,away_team_id").eq("id", data.match_id).maybeSingle();
    if (m.error) fail("trận gắn với bài", m.error.message);
    if (m.data) {
      const sides = await db.from("teams").select("id,short_name,name_en").in("id", [m.data.home_team_id, m.data.away_team_id]);
      if (sides.error) fail("hai đội của trận gắn với bài", sides.error.message);
      const name = (id: number) => { const t = sides.data.find((x) => Number(x.id) === Number(id)); return String(t?.short_name ?? t?.name_en ?? ""); };
      match = { id: Number(data.match_id), slug_vi: String(m.data.slug_vi), slug_en: String(m.data.slug_en), home: name(m.data.home_team_id), away: name(m.data.away_team_id) };
    }
  }
  const { competition, team, match_id: _match, ...rest } = data;
  void _match;
  return { ...rest, links: { competition, team, match }, twin_slug: twin.data?.slug ?? null };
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

/**
 * Bài đã đăng có gắn với một đội hoặc một trận. Đọc một lần rồi lọc trong bộ nhớ: hàng nghìn trang đội và trang trận dùng chung,
 * nên không hỏi cơ sở dữ liệu theo từng trang. Giữ 60 giây.
 */
type Linked = ArticleSummary & { team_id: number | null; match_id: number | null };
let linked: { at: number; rows: Promise<Linked[]> } | null = null;
function loadLinked(): Promise<Linked[]> {
  if (linked && Date.now() - linked.at < 60_000) return linked.rows;
  const rows = (async () => {
    if (!db) return [];
    const { data, error } = await db.from("articles").select(`${SUMMARY},team_id,match_id`).eq("status", "published").or("team_id.not.is.null,match_id.not.is.null").order("published_at", { ascending: false }).limit(500).overrideTypes<Linked[], { merge: false }>();
    if (error) fail("bài gắn với đội và trận", error.message);
    return data;
  })();
  linked = { at: Date.now(), rows };
  rows.catch(() => { linked = null; });
  return rows;
}
export async function getArticlesAbout(locale: Locale, about: { team_id: number } | { match_id: number }, limit = 5): Promise<ArticleSummary[]> {
  const rows = await loadLinked();
  return rows.filter((r) => r.lang === locale && ("match_id" in about ? Number(r.match_id) === about.match_id : Number(r.team_id) === about.team_id)).slice(0, limit);
}
