import assert from "node:assert/strict";
import { test } from "node:test";
import { buildNav, isCurrent, type NavFacts } from "./nav.ts";

const none: NavFacts = { leagues: new Set(), index: false, news: false, knowledge: false, categories: [] };
const full: NavFacts = { leagues: new Set(["premier-league", "la-liga", "championship", "eredivisie", "champions-league"]), index: true, news: true, knowledge: true, categories: [{ slug: "bong-da", name: "Bóng đá" }] };

test("menu đủ dữ liệu: bốn mục chính, giải có Radar AI đứng riêng, giải chỉ số liệu gập lại", () => {
  const nav = buildNav("vi", full);
  assert.deepEqual(nav.main.map((e) => e.label), ["Trận đấu", "Dự báo", "Tin tức", "Tài chính"]);
  assert.deepEqual(nav.leagues.map((e) => e.label), ["Ngoại hạng Anh", "La Liga", "Championship", "Champions League"]);
  assert.deepEqual(nav.others.map((e) => e.label), ["Eredivisie"]);
  assert.deepEqual(nav.explore.map((e) => e.label), ["Radar Index", "Vận động viên", "Lá số fan", "Bảng điểm", "Kiến thức", "Bóng đá"]);
});

test("mục Thể thao chỉ có khi đã nạp số liệu đa môn, trang con vẫn sáng mục cha", () => {
  const e = buildNav("vi", { ...full, sports: true }).main[1]!;
  assert.deepEqual([e.label, isCurrent(e, "/vi/the-thao/bong-ro/nba")], ["Thể thao", true]);
});

test("mục chưa có dữ liệu không vào menu", () => {
  const nav = buildNav("en", none);
  assert.deepEqual(nav.main.map((e) => e.label), ["Matches", "Finance"]);
  assert.deepEqual([nav.leagues, nav.others], [[], []]);
  assert.deepEqual(nav.explore.map((e) => e.label), ["Athletes", "Fan chart", "Scoreboard"]);
});

test("mọi địa chỉ trong menu nằm đúng ngôn ngữ và không trùng nhau", () => {
  for (const locale of ["vi", "en"] as const) {
    const nav = buildNav(locale, { ...full, categories: [] });
    const all = [...nav.main, ...nav.leagues, ...nav.others, ...nav.explore].map((e) => e.href);
    assert.ok(all.every((h) => h === `/${locale}` || h.startsWith(`/${locale}/`)));
    assert.equal(new Set(all).size, all.length);
  }
});

test("mục đang xem: trang chủ không sáng ở trang khác, trang trận và trang đội thuộc Trận đấu, trang con thuộc mục cha", () => {
  const on = (path: string) => { const n = buildNav("vi", full); return [...n.main, ...n.leagues, ...n.explore].filter((e) => isCurrent(e, path)).map((e) => e.label); };
  assert.deepEqual(on("/vi"), ["Trận đấu"]);
  assert.deepEqual(on("/vi/tran-dau/a-b"), ["Trận đấu"]);
  assert.deepEqual(on("/vi/doi-bong/arsenal"), ["Trận đấu"]);
  assert.deepEqual(on("/vi/la-liga"), ["La Liga"]);
  assert.deepEqual(on("/vi/la-liga-2"), []);
  assert.deepEqual(on("/vi/tai-chinh/x"), ["Tài chính"]);
});
