import assert from "node:assert/strict";
import { test } from "node:test";
import { breadcrumbLd, leagueLd, siteLd, teamLd } from "./schema.ts";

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

test("đội: không có huy hiệu hay sân thì không khai; luôn có giải và đường dẫn phân cấp ba bậc", () => {
  const league = { name: "Ngoại hạng Anh", path: "/vi/ngoai-hang-anh" };
  const bare = teamLd(site, { name: "Arsenal", path: "/vi/doi-bong/arsenal", league, home })["@graph"] as Record<string, unknown>[];
  assert.equal("logo" in bare[0]!, false);
  assert.equal("location" in bare[0]!, false);
  assert.equal((bare[1]!.itemListElement as unknown[]).length, 3);
  const full = teamLd(site, { name: "Arsenal", path: "/vi/doi-bong/arsenal", crest: "https://crests.football-data.org/57.png", venue: "Emirates Stadium", league, home })["@graph"] as Record<string, unknown>[];
  assert.equal(full[0]!.logo, "https://crests.football-data.org/57.png");
});

test("giải: liệt kê các đội thành viên", () => {
  const graph = leagueLd(site, { name: "La Liga", path: "/vi/la-liga", season: "2026/27", teams: [{ name: "Real Madrid", path: "/vi/doi-bong/real-madrid" }], home })["@graph"] as Record<string, unknown>[];
  assert.equal((graph[0]!.member as unknown[]).length, 1);
});
