import "server-only";
import { cache } from "react";
import type { Article, ArticleLinks, ArticleSummary, Author, Correction, NewsItem } from "./article-view";
import { db, fail } from "./db";
import type { Locale } from "./i18n";
import { withLiveNumbers } from "./live-source";
import { getMatchBlock, getMatchFaces } from "./match-faces";
import { remember } from "./remember";
import { PAGE_SIZE } from "./news-view";
import { readImage } from "./rich";
import { currentUrl } from "./site";

/** Bài đã đăng, đọc bằng quyền của người đọc ẩn danh: RLS chỉ trả bài đã đăng và đã tới giờ. */
const SUMMARY = "lang,kind,slug,title,summary,published_at,updated_at,noindex,author:authors!inner(slug,name,bio_vi,bio_en)";

type Wanted = { limit?: number; author?: string; /** Khoá giải, hoặc `finance` cho loại bài tài chính. */ filter?: string | null; /** Bỏ qua chừng này bài mới nhất. */ skip?: number };
async function list(locale: Locale, { limit = 30, author, filter, skip = 0 }: Wanted): Promise<NewsItem[]> {
  if (!db) return [];
  const league = filter && filter !== "finance";
  let query = db.from("articles").select(`${SUMMARY},match_id,cover:body->cover,competition:competitions${league ? "!inner" : ""}(slug_en)`).eq("lang", locale).eq("status", "published")
    .order("published_at", { ascending: false }).order("id", { ascending: false }).range(skip, skip + limit - 1);
  if (filter === "finance") query = query.eq("kind", "finance");
  if (league) query = query.eq("competitions.slug_en", filter);
  if (author) query = query.eq("authors.slug", author);
  const { data, error } = await query.overrideTypes<(ArticleSummary & { match_id: number | null; cover: unknown; competition: { slug_en: string } | null })[], { merge: false }>();
  if (error) fail("danh sách bài viết", error.message);
  return data.map(({ competition, match_id, cover, ...a }) => ({ ...a, cover: readImage(cover), match_id: match_id === null ? null : Number(match_id), league: competition?.slug_en ?? null }));
}
export const getArticles = cache((locale: Locale, limit = 30): Promise<NewsItem[]> => list(locale, { limit }));
/** Một trang của danh sách, đọc đúng số bài của trang đó. */
export const getArticlePage = (locale: Locale, page: number, wanted: Pick<Wanted, "author" | "filter"> = {}, size = PAGE_SIZE): Promise<NewsItem[]> => list(locale, { ...wanted, limit: size, skip: (page - 1) * size });

/** Loại và giải của mọi bài đã đăng: đủ để đếm từng ô lọc và số trang mà không đọc nội dung bài. */
export const getArticleIndex = cache(async (locale: Locale, author?: string): Promise<Pick<NewsItem, "kind" | "league">[]> => {
  const out: Pick<NewsItem, "kind" | "league">[] = [];
  // Mỗi lượt Supabase trả tối đa 1.000 dòng.
  for (let from = 0; db; from += 1000) {
    let query = db.from("articles").select(`kind,competition:competitions(slug_en)${author ? ",author:authors!inner(slug)" : ""}`).eq("lang", locale).eq("status", "published").order("id").range(from, from + 999);
    if (author) query = query.eq("authors.slug", author);
    const { data, error } = await query.overrideTypes<{ kind: NewsItem["kind"]; competition: { slug_en: string } | null }[], { merge: false }>();
    if (error) fail("số bài viết", error.message);
    out.push(...data.map((a) => ({ kind: a.kind, league: a.competition?.slug_en ?? null })));
    if (data.length < 1000) break;
  }
  return out;
});

/** Bản ngôn ngữ kia của bài, nhớ một phút: chỉ đổi khi bản đó được đăng hay gỡ, nên liên kết đổi ngôn ngữ có thể chậm tối đa một phút. */
const twinSlug = remember(60_000, async (key: string): Promise<string | null> => {
  const [group, locale] = key.split("|") as [string, string];
  const { data, error } = await db!.from("articles").select("slug").eq("translation_group", group).neq("lang", locale).eq("status", "published").maybeSingle();
  if (error) fail("bản ngôn ngữ kia của bài", error.message);
  return data?.slug ?? null;
});

/** Bảng chưa có (migration 0046 chưa chạy trên cơ sở dữ liệu này): coi như chưa có dữ liệu, không làm hỏng trang bài. */
const missingTable = (code: string | undefined) => code === "PGRST205" || code === "42P01";

/** Đính chính công khai của một bài. RLS đã ẩn các lần sửa lỗi chữ và bổ sung. */
async function getCorrections(id: number): Promise<Correction[]> {
  const { data, error } = await db!.from("article_corrections").select("note,made_at").eq("article_id", id).eq("kind", "correction").order("made_at", { ascending: false });
  if (error && !missingTable(error.code)) fail("đính chính của bài", error.message);
  return data ?? [];
}

/** Đường dẫn cũ của một bài đã đổi đường dẫn: trả đường dẫn đang dùng, hoặc null. Chỉ hỏi khi không thấy bài. */
export const getMovedSlug = cache(async (locale: Locale, slug: string): Promise<string | null> => {
  if (!db) return null;
  const { data, error } = await db.from("article_slugs").select("article:articles!inner(slug,status)").eq("lang", locale).eq("slug", slug).eq("article.status", "published").maybeSingle().overrideTypes<{ article: { slug: string } }, { merge: false }>();
  if (error && !missingTable(error.code)) fail("đường dẫn cũ của bài", error.message);
  return data?.article.slug ?? null;
});

export const getArticle = cache(async (locale: Locale, slug: string): Promise<Article | null> => {
  if (!db) return null;
  type Row = Omit<Article, "twin_slug" | "links" | "corrections"> & { id: number; translation_group: string; competition: ArticleLinks["competition"]; team: ArticleLinks["team"]; match_id: number | null };
  const { data, error } = await db.from("articles").select(`${SUMMARY},id,translation_group,body,sources,seo_title,seo_description,competition:competitions(slug_en,name_vi,name_en),team:teams(id,slug_en,name_en),match_id`).eq("lang", locale).eq("slug", slug).eq("status", "published").maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) fail("bài viết", error.message);
  if (!data) return null;
  // Hai lượt hỏi đi cùng lúc; trận đọc qua `getMatchFaces` để khối số liệu trong bài dùng lại, không hỏi lần hai.
  const [twin, { faces }, corrections, now] = await Promise.all([
    twinSlug(`${data.translation_group}|${locale}`),
    getMatchFaces([data.match_id === null ? null : Number(data.match_id)]),
    getCorrections(data.id),
    withLiveNumbers(data.kind, locale, data.body),
    // Làm nóng khối số liệu của bài ngay ở chặng này, để lúc vẽ không phải thêm một chặng hỏi nữa.
    data.match_id === null ? null : getMatchBlock(String(data.match_id)),
  ]);
  const face = data.match_id === null ? undefined : faces.get(Number(data.match_id));
  const match: ArticleLinks["match"] = face ? { id: face.match.id, slug_vi: face.match.slug_vi, slug_en: face.match.slug_en, home: face.home.short_name, away: face.away.short_name } : null;
  const { competition, team, match_id: _match, ...rest } = data;
  void _match;
  return { ...rest, ...now, sources: rest.sources.map((s) => ({ ...s, url: currentUrl(s.url) })), links: { competition, team, match }, twin_slug: twin, corrections };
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
const loadLinked = remember(60_000, async (): Promise<Linked[]> => {
  if (!db) return [];
  const { data, error } = await db.from("articles").select(`${SUMMARY},team_id,match_id`).eq("status", "published").or("team_id.not.is.null,match_id.not.is.null").order("published_at", { ascending: false }).limit(500).overrideTypes<Linked[], { merge: false }>();
  if (error) fail("bài gắn với đội và trận", error.message);
  return data;
});
export async function getArticlesAbout(locale: Locale, about: { team_id: number } | { match_id: number }, limit = 5): Promise<ArticleSummary[]> {
  const rows = await loadLinked();
  return rows.filter((r) => r.lang === locale && ("match_id" in about ? Number(r.match_id) === about.match_id : Number(r.team_id) === about.team_id)).slice(0, limit);
}
