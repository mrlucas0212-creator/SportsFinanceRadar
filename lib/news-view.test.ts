import assert from "node:assert/strict";
import { test } from "node:test";
import type { NewsItem } from "./article-view.ts";
import { arrangeNews, byFilter, modelHit, newsFilters, nextReads, pageHref, pageOf, pagesOf, type Faces, type MatchFace } from "./news-view.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const item = (slug: string, match_id: number | null, league: string | null = "premier-league", kind: NewsItem["kind"] = "preview"): NewsItem =>
  ({ lang: "vi", kind, slug, title: slug, summary: "", published_at: "2026-12-24T00:00:00Z", updated_at: "2026-12-24T00:00:00Z", noindex: false, author: { slug: "a", name: "A", bio_vi: "", bio_en: "" }, match_id, league, cover: null });
const face = (id: number, kickoff_at: string, score: [number, number] | null = null, p: MatchFace["p"] = { p_home: 0.5, p_draw: 0.3, p_away: 0.2 }): [number, MatchFace] => [id, {
  match: { id, round: "18", kickoff_at, kickoff_confirmed: true, status: score ? "finished" : "scheduled", home_team_id: 1, away_team_id: 2, home_score: score?.[0] ?? null, away_score: score?.[1] ?? null, slug_vi: "x", slug_en: "x" },
  home: { id: 1, short_name: "A", code: null, crest: null }, away: { id: 2, short_name: "B", code: null, crest: null }, season_start: "2026-08-01", p }];

test("xếp tin: trận sắp đá gần nhất lên đầu, mỗi bài một lần, bài đã có kết quả tách riêng", () => {
  const items = [item("xa", 1), item("gan", 2), item("xong", 3), item("phan-tich", null, null, "analysis"), item("dang-da", 4)];
  const faces: Faces = new Map([face(1, "2026-12-28T15:00:00Z"), face(2, "2026-12-26T15:00:00Z"), face(3, "2026-12-22T15:00:00Z", [2, 0]), face(4, "2026-12-26T11:00:00Z")]);
  const r = arrangeNews(items, faces, now);
  assert.equal(r.lead?.slug, "gan"); // trận đã bóng lăn không còn là "trận gần nhất"
  assert.deepEqual([r.upcoming, r.checked, r.more].map((l) => l.map((a) => a.slug)), [["dang-da", "xa"], ["xong"], ["phan-tich"]]);
  assert.equal(arrangeNews([], faces, now).lead, null);
  assert.equal(arrangeNews([item("xong", 3), item("phan-tich", null)], faces, now).lead?.slug, "xong"); // không có trận sắp đá: bài mới nhất
});

test("ô lọc chỉ hiện khi có ít nhất hai mục, khoá lạ không lọc ra bài nào", () => {
  assert.deepEqual(newsFilters("vi", [item("a", 1)]), []);
  const items = [item("a", 1), item("b", 2, "la-liga"), item("c", null, null, "finance")];
  assert.deepEqual(newsFilters("vi", items).map((f) => [f.key, f.count]), [["premier-league", 1], ["la-liga", 1], ["finance", 1]]);
  assert.deepEqual(byFilter(items, "la-liga").map((a) => a.slug), ["b"]);
  assert.equal(byFilter(items, null).length, 3);
});

test("Radar AI trúng hay trượt, và bài đọc tiếp ưu tiên cùng giải", () => {
  assert.equal(modelHit(face(1, "2026-12-22T15:00:00Z", [2, 0])[1]), true);
  assert.equal(modelHit(face(1, "2026-12-22T15:00:00Z", [0, 1])[1]), false);
  assert.equal(modelHit(face(1, "2026-12-28T15:00:00Z")[1]), null);
  assert.equal(modelHit(face(1, "2026-12-22T15:00:00Z", [0, 1], null)[1]), null);
  assert.deepEqual(nextReads([item("a", 1), item("b", 2, "la-liga"), item("c", 3)], { slug: "a", league: "premier-league" }, 2).map((a) => a.slug), ["c", "b"]);
});

test("số trang: chỉ một cách viết hợp lệ; trang 1 không mang tham số; giữ ô lọc khi sang trang", () => {
  assert.deepEqual([undefined, "1", "12"].map(pageOf), [1, 1, 12]);
  for (const bad of ["0", "-1", "02", "1.5", "x", "", "99999", ["2", "3"]]) assert.equal(pageOf(bad), null, String(bad));
  assert.deepEqual([0, 1, 24, 25, 49].map(pagesOf), [1, 1, 1, 2, 3]);
  assert.equal(pageHref("/vi/tin-tuc", "vi", 1), "/vi/tin-tuc");
  assert.equal(pageHref("/vi/tin-tuc", "vi", 2, { param: "muc", key: "la-liga" }), "/vi/tin-tuc?muc=la-liga&trang=2");
  assert.equal(pageHref("/en/news", "en", 1, { param: "topic", key: "finance" }), "/en/news?topic=finance");
});
