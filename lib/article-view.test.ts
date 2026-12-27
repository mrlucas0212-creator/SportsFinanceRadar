import assert from "node:assert/strict";
import { test } from "node:test";
import { articleAlternates, articleLd, articlePath, authorPath, figuresAsOf, type Article } from "./article-view.ts";

const article: Article = {
  lang: "vi", kind: "analysis", slug: "bai-thu", title: "Bài thử", summary: "Tóm tắt", published_at: "2026-12-24T03:00:00Z", updated_at: "2026-12-24T04:00:00Z", noindex: false,
  author: { slug: "ban-bien-tap", name: "Ban biên tập Sports Finance Radar", bio_vi: "", bio_en: "" },
  body: { answer_box: "Trả lời", sections: [{ layer: "data", heading: "A", paragraphs: ["B"] }], key_numbers: [], faq: [{ q: "Hỏi?", a: "Đáp." }] },
  sources: [{ name: "Nguồn", url: "https://example.test/a" }], seo_title: "Bài thử", seo_description: "Mô tả", links: { competition: null, team: null, match: null }, twin_slug: null, corrections: [],
};
const site = { name: "Sports Finance Radar", url: "https://example.test" };

test("mỗi ngôn ngữ một đường dẫn riêng", () => {
  assert.equal(articlePath("vi", "a"), "/vi/tin-tuc/a");
  assert.equal(articlePath("en", "a"), "/en/news/a");
  assert.equal(authorPath("en", "x"), "/en/authors/x");
});

test("bài chỉ có một ngôn ngữ thì không khai bản kia; có bản kia thì khai cả x-default", () => {
  assert.deepEqual(articleAlternates(article), { canonical: "/vi/tin-tuc/bai-thu" });
  assert.deepEqual(articleAlternates({ lang: "en", slug: "test", twin_slug: "bai-thu" }), { canonical: "/en/news/test", languages: { en: "/en/news/test", vi: "/vi/tin-tuc/bai-thu", "x-default": "/vi/tin-tuc/bai-thu" } });
});

test("dữ liệu có cấu trúc: tác giả tập thể là tổ chức, có đường dẫn phân cấp, hỏi đáp và nguồn", () => {
  const graph = articleLd(article, site)["@graph"] as Record<string, unknown>[];
  assert.deepEqual(graph.map((g) => g["@type"]), ["NewsArticle", "BreadcrumbList", "FAQPage"]);
  assert.equal((graph[0]!.author as { "@type": string })["@type"], "Organization");
  assert.equal((graph[0]!.citation as unknown[]).length, 1);
  const person = articleLd({ ...article, kind: "explainer", author: { ...article.author, slug: "lucas" }, body: { ...article.body, faq: [] } }, site)["@graph"] as Record<string, unknown>[];
  assert.deepEqual(person.map((g) => g["@type"]), ["Article", "BreadcrumbList"]);
  assert.equal((person[0]!.author as { "@type": string })["@type"], "Person");
});

test("ảnh của bài vào dữ liệu có cấu trúc khi có, không có thì không ghi trường rỗng", () => {
  const site = { name: "SFR", url: "https://example.test" };
  const first = (image: string | null) => (articleLd(article, site, image)["@graph"][0] as { image?: string[] });
  assert.deepEqual(first("/the/vi/tran-1-aaaaaaaa.png").image, ["https://example.test/the/vi/tran-1-aaaaaaaa.png"]);
  assert.equal("image" in first(null), false);
});

test("ảnh chụp trong dữ liệu có cấu trúc: kích cỡ, người giữ quyền và giấy phép", () => {
  const image = { url: "https://x.supabase.co/a.webp", w: 1600, h: 900, alt: "Khán đài", credit: "Lan", licence: "" };
  const of = (i: Parameters<typeof articleLd>[2]) => (articleLd(article, { name: "S", url: "https://s.example" }, i)["@graph"][0] as { image?: unknown[] }).image;
  assert.deepEqual(of(image), [{ "@type": "ImageObject", url: image.url, width: 1600, height: 900, caption: "Khán đài", creditText: "Lan" }]);
  assert.equal((of({ ...image, licence: "https://l.example" })![0] as { license: string }).license, "https://l.example");
  assert.equal(of(null), undefined);
});

test("bài nhận định nói rõ số liệu tính đến lúc nào; bài đã sửa thì không khẳng định một giờ; loại khác không ghi", () => {
  const links = { ...article.links, match: { id: 1, slug_vi: "a", slug_en: "a", home: "A", away: "B" } };
  // 18:05 UTC là 01:05 hôm sau ở Việt Nam.
  const preview = { ...article, kind: "preview" as const, links, published_at: "2026-12-26T18:05:25.430737+00:00", updated_at: "2026-12-26T18:05:25.430737+00:00" };
  assert.equal(figuresAsOf(preview), "Số liệu tính đến 01:05 ngày 27/12/2026 (giờ Việt Nam). Thứ hạng có thể đổi khi các đội khác đá thêm.");
  assert.equal(figuresAsOf({ ...preview, lang: "en" }), "Figures as of 18:05 UTC on 26 December 2026. League positions can change as other teams play.");
  const edited = { ...preview, updated_at: "2026-12-27T02:00:00Z" };
  assert.equal(figuresAsOf(edited), "Số liệu tính đến lúc bài được đăng hoặc cập nhật gần nhất. Thứ hạng có thể đổi khi các đội khác đá thêm.");
  assert.equal(figuresAsOf({ ...edited, lang: "en" }), "Figures as of publication or the latest update. League positions can change as other teams play.");
  assert.equal(figuresAsOf({ ...preview, kind: "recap" }), null);
  assert.equal(figuresAsOf(article), null);
});
