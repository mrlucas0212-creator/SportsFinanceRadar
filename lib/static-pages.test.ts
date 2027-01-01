import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { monthPath } from "./board.ts";
import { SECURITY, ttlOf } from "./edge-cache.ts";
import { DATA_FILES, fileOf, homeScript, monthFiles, planFiles, PREFETCH_RULES, staticPaths } from "./static-pages.ts";

test("chỉ phát tĩnh trang VI và EN đã dựng xong, không phải trang ban biên tập hay quản trị", () => {
  const routes = Object.fromEntries(["/vi", "/en/scoreboard", "/vi/tran-dau/a-b-1", "/vi/tin-tuc", "/en/knowledge/x", "/vi/quan-tri", "/sitemap.xml", "/_not-found", "/vi/../x"].map((p) => [p, {}]));
  assert.deepEqual(staticPaths({ routes: { ...routes, "/vi/mat": {} } }, (p) => (p === "/vi/mat" ? 404 : 200)), ["/en/scoreboard", "/vi", "/vi/tran-dau/a-b-1"]);
  assert.equal(fileOf("/vi/bang-diem"), "vi/bang-diem.html");
});

test("danh sách tìm kiếm có tệp dựng sẵn cho từng ngôn ngữ", () => {
  assert.deepEqual(DATA_FILES, ["/tim-kiem.vi.json", "/tim-kiem.en.json"]);
  for (const f of DATA_FILES) assert.match(readFileSync(`app${f}/route.ts`, "utf8"), /force-static/);
});

test("lịch từng tháng được chép ra tệp tĩnh, đúng đường dẫn trình duyệt hỏi", () => {
  const routes = Object.fromEntries([monthPath("vi", "2027-01"), monthPath("en", "2026-08"), "/lich-thang/[file]", "/vi", "/tim-kiem.vi.json"].map((p) => [p, {}]));
  assert.deepEqual(monthFiles({ routes }), ["/lich-thang/en-2026-08.json", "/lich-thang/vi-2027-01.json"]);
  assert.match(readFileSync("app/lich-thang/[file]/route.ts", "utf8"), /force-static/);
});

test("tệp tĩnh mang đủ tiêu đề bảo mật như trang qua Worker", () => {
  const rules = new Map<string, string[]>();
  let at = "";
  for (const line of readFileSync("public/_headers", "utf8").split("\n")) {
    if (line.startsWith("/")) rules.set((at = line), []);
    else if (line.startsWith("  ")) rules.get(at)!.push(line.trim());
  }
  assert.deepEqual(rules.get("/*"), SECURITY.map(([k, v]) => `${k}: ${v}`));
});

test("không tải trước trang phải dựng theo lượt xem", () => {
  const [match, { not }] = PREFETCH_RULES.prefetch[0].where.and;
  assert.ok(match.href_matches.includes("/vi/*"));
  for (const p of ["/vi/tin-tuc", "/en/news", "/vi/kien-thuc", "/en/knowledge", "/vi/tac-gia", "/en/authors", "/vi/chuyen-muc", "/vi/quan-tri"]) {
    assert.ok(not.href_matches.includes(p) && not.href_matches.includes(`${p}/*`), p);
    assert.notEqual(ttlOf(p), ttlOf("/vi"), p);
  }
});

test("mở địa chỉ cũ thì về tên miền chính, giữ nguyên đường dẫn", () => {
  const go = (host: string) => {
    let to = "";
    new Function("location", homeScript("https://ten-mien.com"))({ host, pathname: "/vi/bang-diem", search: "?a=1", hash: "#b", replace: (u: string) => { to = u; } });
    return to;
  };
  assert.equal(go("cu.workers.dev"), "https://ten-mien.com/vi/bang-diem?a=1#b");
  assert.equal(go("ten-mien.com"), "");
  for (const s of ["https://lucas-sport.radarss.workers.dev", "http://localhost:3000", ""]) assert.equal(homeScript(s), "");
});

test("sắp chạm trần số tệp thì bỏ câu trả lời cất sẵn, còn xa thì giữ nguyên", () => {
  assert.deepEqual(planFiles(1_800, 8_800), { total: 10_600, dropAnswers: false, note: null });
  assert.match(planFiles(3_000, 13_000).note!, /16000 trên 20000/);
  const full = planFiles(4_000, 15_500);
  assert.equal(full.dropAnswers, true);
  assert.equal(full.total, 4_000);
  assert.match(planFiles(19_500, 10).note!, /vẫn còn 19500 tệp/);
});
