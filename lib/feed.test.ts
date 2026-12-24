import assert from "node:assert/strict";
import { test } from "node:test";
import type { ArticleSummary } from "./article-view.ts";
import { articleItems, feedPath, newsSitemapXml, rssXml } from "./feed.ts";

const site = { name: "Sports Finance Radar", url: "https://example.com" };
const author = { slug: "ban-bien-tap", name: "Ban biên tập", bio_vi: "", bio_en: "" };
const article = (over: Partial<ArticleSummary>): ArticleSummary => ({ lang: "en", kind: "analysis", slug: "arsenal-stay-top", title: "Arsenal & the title race", summary: "A <short> summary", published_at: "2026-12-24T08:00:00Z", updated_at: "2026-12-24T08:00:00Z", noindex: false, author, ...over });

test("RSS tiếng Anh: đường dẫn bài tiếng Anh, ký tự đặc biệt được thoát, có liên kết tới chính nó", () => {
  const xml = rssXml("en", site, "desc", articleItems([article({})], site));
  assert.ok(xml.includes("<link>https://example.com/en/articles/arsenal-stay-top</link>"));
  assert.ok(xml.includes("Arsenal &amp; the title race"));
  assert.ok(xml.includes("A &lt;short&gt; summary"));
  assert.ok(xml.includes('href="https://example.com/rss.en.xml"'));
  assert.ok(xml.includes("<language>en</language>"));
  assert.equal(feedPath("vi"), "/rss.xml");
});

test("sitemap tin: chỉ bài trong hai ngày, bỏ bài không lập chỉ mục và bài hẹn giờ chưa tới", () => {
  const now = new Date("2026-12-25T00:00:00Z");
  const xml = newsSitemapXml(site, [
    article({}),
    article({ slug: "cu", published_at: "2026-12-20T00:00:00Z" }),
    article({ slug: "an", noindex: true }),
    article({ slug: "hen-gio", published_at: "2026-12-26T00:00:00Z" }),
    article({ lang: "vi", slug: "bai-viet-moi", title: "Bài mới" }),
  ], now);
  assert.equal(xml.match(/<url>/g)?.length, 2);
  assert.ok(xml.includes("https://example.com/vi/bai-viet/bai-viet-moi"));
  assert.ok(xml.includes("<news:language>vi</news:language>"));
  assert.ok(!xml.includes("/cu<") && !xml.includes("/an<") && !xml.includes("hen-gio"));
});
