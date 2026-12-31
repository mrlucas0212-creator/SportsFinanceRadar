import assert from "node:assert/strict";
import { test } from "node:test";
import { breadcrumbLd, datasetLd, leagueLd, siteLd, teamLd, termSetLd } from "./schema.ts";

const site = { name: "Sports Finance Radar", url: "https://example.test" };
const home = { name: "Trang chủ", path: "/vi" };

test("đường dẫn phân cấp đánh số từ 1 và dùng địa chỉ đầy đủ", () => {
  const ld = breadcrumbLd(site, [home, { name: "Ngoại hạng Anh", path: "/vi/ngoai-hang-anh" }]);
  assert.deepEqual(ld.itemListElement.map((i) => [i.position, i.item]), [[1, "https://example.test/vi"], [2, "https://example.test/vi/ngoai-hang-anh"]]);
});

test("trang chủ khai tổ chức, trang và ô tìm kiếm của chính trang", () => {
  const graph = siteLd(site, { locale: "vi", description: "Mô tả", logo: "/icons/icon-512.png", searchPath: "/vi/tim-kiem" })["@graph"] as Record<string, unknown>[];
  assert.deepEqual(graph.map((g) => g["@type"]), ["Organization", "WebSite"]);
  assert.match(JSON.stringify(graph[1]), /tim-kiem\?q=\{search_term_string\}/);
});

test("đội: không có huy hiệu hay sân thì không khai; luôn có giải", () => {
  const league = { name: "Ngoại hạng Anh", path: "/vi/ngoai-hang-anh" };
  const bare = teamLd(site, { name: "Arsenal", path: "/vi/doi-bong/arsenal", league })["@graph"] as Record<string, unknown>[];
  assert.equal("logo" in bare[0]!, false);
  assert.equal("location" in bare[0]!, false);
  assert.equal((bare[0]!.memberOf as { url: string }).url, "https://example.test/vi/ngoai-hang-anh");
  const full = teamLd(site, { name: "Arsenal", path: "/vi/doi-bong/arsenal", crest: "https://crests.football-data.org/57.png", venue: "Emirates Stadium", league })["@graph"] as Record<string, unknown>[];
  assert.equal(full[0]!.logo, "https://crests.football-data.org/57.png");
});

test("giải: liệt kê các đội thành viên", () => {
  const graph = leagueLd(site, { name: "La Liga", path: "/vi/la-liga", season: "2026/27", teams: [{ name: "Real Madrid", path: "/vi/doi-bong/real-madrid" }, { name: "Đội chưa có trang" }] })["@graph"] as Record<string, unknown>[];
  assert.deepEqual((graph[0]!.member as { url?: string }[]).map((m) => m.url), ["https://example.test/vi/doi-bong/real-madrid", undefined]);
});

test("chuỗi số tài chính: bộ dữ liệu ghi nguồn gốc là bên công bố số, trang chỉ là bên đăng lại", () => {
  const graph = datasetLd(site, { name: "Lãi suất Fed", description: "Mô tả", path: "/vi/tai-chinh/lai-suat-fed", sources: [{ name: "Federal Reserve Bank of New York", url: "https://www.newyorkfed.org" }], first: "2025-12-01", last: "2026-12-23", updated: "2026-12-24T09:00:00Z", unit: "%" })["@graph"] as Record<string, unknown>[];
  assert.equal(graph[0]!.temporalCoverage, "2025-12-01/2026-12-23");
  assert.equal((graph[0]!.creator as { name: string }[])[0]!.name, "Federal Reserve Bank of New York");
  assert.equal((graph[0]!.publisher as { name: string }).name, "Sports Finance Radar");
});

test("bộ thuật ngữ: mỗi mục có tên, định nghĩa và địa chỉ riêng", () => {
  const ld = termSetLd(site, { name: "Thuật ngữ", description: "Mô tả", path: "/vi/thuat-ngu", locale: "vi", terms: [{ name: "Xác suất", short: "Khả năng", path: "/vi/thuat-ngu/xac-suat" }] });
  assert.deepEqual(ld.hasDefinedTerm, [{ "@type": "DefinedTerm", name: "Xác suất", description: "Khả năng", url: "https://example.test/vi/thuat-ngu/xac-suat" }]);
});
