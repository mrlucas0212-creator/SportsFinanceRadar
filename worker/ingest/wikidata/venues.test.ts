import assert from "node:assert/strict";
import { test } from "node:test";
import { TEAM_QIDS, STALE_ON_WIKIDATA } from "./teams.ts";
import { parseRows, pickCapacity, pickVenue, teamVenues, venueQuery, type VenueRow } from "./venues.ts";

// Mã và con số ở đây là giả, chỉ để kiểm cách chọn.
const row = (over: Partial<VenueRow>): VenueRow => ({ club: "Q1", venue: "Q10", name: "Sân A", rank: "normal", ended: false, closed: false, country_code: "GB", capacity: 30000, capacity_rank: "normal", capacity_at: null, ...over });

test("bảng ghép: mỗi đội một mã Q hợp lệ, không trùng; đội bị bỏ phải có trong bảng", () => {
  const qids = Object.values(TEAM_QIDS);
  assert.ok(qids.every((q) => /^Q\d+$/.test(q)));
  assert.equal(new Set(qids).size, qids.length, "hai đội không thể chung một mục");
  assert.ok(Object.keys(TEAM_QIDS).every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)));
  assert.ok(Object.keys(STALE_ON_WIKIDATA).every((s) => s in TEAM_QIDS));
  assert.match(venueQuery(["Q1", "Q2"]), /VALUES \?club \{ wd:Q1 wd:Q2 \}/);
});

test("chọn sân: bỏ sân đã thôi dùng hoặc đã đóng, ưu tiên hạng ưu tiên", () => {
  assert.equal(pickVenue([row({}), row({ venue: "Q11", name: "Sân cũ", ended: true })])?.key, "Q10");
  assert.equal(pickVenue([row({}), row({ venue: "Q11", name: "Sân đóng", closed: true })])?.key, "Q10");
  assert.equal(pickVenue([row({}), row({ venue: "Q12", name: "Sân tập", rank: "normal" }), row({ venue: "Q13", name: "Sân chính", rank: "preferred" })])?.name, "Sân chính");
});

test("hai sân còn hiệu lực mà không phân biệt được: không chọn", () => {
  assert.equal(pickVenue([row({}), row({ venue: "Q11", name: "Sân B" })]), null);
  assert.equal(pickVenue([]), null);
  assert.equal(pickVenue([row({ name: null })]), null, "sân chưa có tên thì bỏ");
});

test("sức chứa: ưu tiên, rồi mới nhất; mơ hồ thì để trống", () => {
  assert.equal(pickCapacity([row({ capacity: 99000 }), row({ capacity: 105000, capacity_rank: "preferred" })]), 105000);
  assert.equal(pickCapacity([row({ capacity: 25178, capacity_at: "2012-01-01" }), row({ capacity: 33000, capacity_at: "2020-01-01" })]), 33000);
  assert.equal(pickCapacity([row({ capacity: 51500 }), row({ capacity: 57000 })]), null);
  assert.equal(pickCapacity([row({ capacity: null })]), null);
  assert.equal(pickVenue([row({ capacity: 51500 }), row({ capacity: 57000 })])?.capacity, null, "vẫn nhận sân, chỉ bỏ sức chứa");
});

test("ghép về đội: đội bị đánh dấu sân cũ thì bỏ qua, đội không rõ thì báo", () => {
  const teams = { a: "Q1", b: "Q2", c: "Q3" };
  const rows = [row({}), row({ club: "Q2", venue: "Q20" }), row({ club: "Q2", venue: "Q21", name: "Sân B2" }), row({ club: "Q3", venue: "Q30" })];
  const out = teamVenues(rows, teams, { c: "sân cũ" });
  assert.deepEqual(out.venues.map((v) => [v.team_slug, v.key]), [["a", "Q10"]]);
  assert.deepEqual(out.unclear, ["b"]);
});

test("đọc kết quả SPARQL", () => {
  const u = (id: string) => ({ value: `http://www.wikidata.org/entity/${id}` });
  const rows = parseRows({ results: { bindings: [
    { club: u("Q1"), venue: u("Q10"), venueLabel: { value: "Sân A" }, rank: { value: "http://wikiba.se/ontology#PreferredRank" }, cc: { value: "GB" }, cap: { value: "60338" }, capRank: { value: "http://wikiba.se/ontology#NormalRank" } },
    { club: u("Q1"), venue: u("Q11"), venueLabel: { value: "Q11" }, rank: { value: "http://wikiba.se/ontology#NormalRank" }, end: { value: "2006-01-01T00:00:00Z" }, cap: { value: "12.5" } },
  ] } });
  assert.deepEqual(rows[0], { club: "Q1", venue: "Q10", name: "Sân A", rank: "preferred", ended: false, closed: false, country_code: "GB", capacity: 60338, capacity_rank: "normal", capacity_at: null });
  assert.deepEqual([rows[1]!.name, rows[1]!.ended, rows[1]!.capacity], [null, true, null]);
  assert.throws(() => parseRows({}));
});
