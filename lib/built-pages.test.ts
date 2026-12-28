import assert from "node:assert/strict";
import { test } from "node:test";
import { brokenLinks, overBudget, type BuiltPage } from "./built-pages.ts";

const page = (path: string, html = "", over: Partial<BuiltPage> = {}): BuiltPage => ({ path, html, html_gz: 1000, js_gz: 1000, ...over });

test("trang vượt ngân sách bị nêu tên; trang quản trị được mang JS nặng", () => {
  const budget = { html: 1, html_gz: 2, js_gz: 3 };
  assert.deepEqual(overBudget([page("/vi", "x".repeat(1000), { html_gz: 2000, js_gz: 3000 })], budget), []);
  assert.deepEqual(overBudget([page("/vi/a", "ê".repeat(600))], budget), ["/vi/a: HTML 1 KB, ngân sách 1 KB"]); // đếm byte, không đếm chữ
  assert.deepEqual(overBudget([page("/vi/b", "", { html_gz: 5000, js_gz: 9000 })], budget), ["/vi/b: HTML sau nén 5 KB, ngân sách 2 KB", "/vi/b: JS sau nén 9 KB, ngân sách 3 KB"]);
  assert.deepEqual(overBudget([page("/vi/quan-tri", "", { js_gz: 9000 })], budget), []);
});

test("liên kết gãy: trang không có, mục không có; mỗi đích báo một lần", () => {
  const a = (href: string) => `<a class="x" href="${href}">x</a>`;
  const good = [a("/en"), a("/en#bang"), a("#dau"), a("/vi?tab=1&amp;x=2"), a("/vi/tran-dau/a-b-2026-12-20"), a("/vi/tin-tuc"), a("/rss.xml"), a("https://example.com/khong"), a("//example.com/khong"), `<script>"<a href=\\"/khong-co\\">"</script>`].join("");
  assert.deepEqual(brokenLinks([page("/vi", `<h1 id="dau">x</h1>${good}`), page("/en", '<h2 id="bang">x</h2>')]), []);
  assert.deepEqual(brokenLinks([page("/vi", a("/vi/khong-co") + a("/en#sai") + a("#mat")), page("/en", a("/vi/khong-co"))]), [
    "/vi dẫn tới /vi/khong-co: không có trang này", "/vi dẫn tới /en#sai: trang đó không có mục này", "/vi dẫn tới /vi#mat: trang đó không có mục này",
  ]);
});

test("bản dựng không có số liệu không báo nhầm trang giải, trang chỉ số; bản có số liệu thì thiếu là báo", () => {
  const links = '<a href="/">x</a><a href="/en/la-liga">x</a><a href="/vi/tai-chinh/lam-phat-my">x</a>';
  assert.deepEqual(brokenLinks([page("/vi", links)]), []);
  assert.deepEqual(brokenLinks([page("/vi", links), page("/vi/ngoai-hang-anh")]), ["/vi dẫn tới /en/la-liga: không có trang này", "/vi dẫn tới /vi/tai-chinh/lam-phat-my: không có trang này"]);
});
