import assert from "node:assert/strict";
import { test } from "node:test";
import { columnNames, formOf, hit, inWindow, lead, mark, nearest, periodName, pickSpotlight, SPORTS, sportPath, winner } from "./sports.ts";

test("đường dẫn từng môn không trùng nhau ở mỗi ngôn ngữ", () => {
  for (const l of ["vi", "en"] as const) assert.equal(new Set(SPORTS.map((s) => sportPath(l, s.key))).size, SPORTS.length);
  assert.equal(sportPath("vi", "basketball", "nba"), "/vi/the-thao/bong-ro/nba");
});
test("bên thắng: luân lưu, cricket theo bên thắng của nguồn, chưa xong thì chưa có", () => {
  assert.equal(winner({ st: "finished", s: [1, 1], n: { pen: [2, 4] } }), 2);
  assert.equal(winner({ st: "finished", s: [300, 250], n: { cr: ["300", "250/9"] } }), 1);
  assert.equal(winner({ st: "finished", s: [110, 111], n: { cr: ["110/5", "111/4"], win: "away" } }), 2);
  assert.equal(winner({ st: "live", s: [5, 0], n: null }), null);
});
test("đường dẫn điểm: cộng dồn, bóng chuyền cộng theo séc", () => {
  assert.deepEqual(lead("basketball", [[20, 25], [30, 20]]), [-5, 5]);
  assert.deepEqual(lead("volleyball", [[25, 10], [20, 25], [25, 23]]), [1, 0, 1]);
});
test("tên hiệp, chữ viết tắt", () => {
  assert.deepEqual([periodName("vi", "basketball", 0), periodName("en", "basketball", 4), periodName("en", "ice-hockey", 2), periodName("vi", "volleyball", 4), periodName("vi", "baseball", 9)], ["H1", "OT", "P3", "S5", "10"]);
  assert.deepEqual([mark(["Sacramento Kings", "SAC"]), mark(["Real Madrid", null]), mark(["Färjestad", null]), mark(["Đà Nẵng", null])], ["SAC", "RM", "FAR", "DN"]);
});
test("cột cuối là luân lưu khi có cờ; trang tổng giữ trận gần lúc này nhất", () => {
  const p = [[0, 0], [1, 1], [0, 0], [0, 0], [1, 0]] as [number, number][];
  assert.deepEqual([columnNames("vi", "ice-hockey", { p, n: { ot: true, so: true } }), columnNames("en", "ice-hockey", { p, n: null }).at(-1)], [["H1", "H2", "H3", "HP", "LL"], "OT"]);
  const at = (h: number) => ({ at: new Date(h * 3_600_000).toISOString() });
  assert.deepEqual(nearest([at(0), at(20), at(30), at(50)], 28 * 3_600_000, 2), [at(20), at(30)]);
});
test("phong độ năm trận cuối, cũ trước mới sau", () => {
  const f = formOf([{ home: 1, away: 2, at: "2026-01-02", result: 2 }, { home: 1, away: 2, at: "2026-01-01", result: 0 }, { home: 2, away: 1, at: "2026-01-03", result: 1 }]);
  assert.deepEqual([f.get(1), f.get(2)], [[1, -1, 0], [-1, 1, 0]]);
});
test("trận tâm điểm phải có xác suất, ưu tiên cân sức", () => {
  assert.equal(pickSpotlight([{ id: 1, q: null, strength: 9 }, { id: 2, q: [0.9, 0, 0.1], strength: 0 }, { id: 3, q: [0.5, 0, 0.5], strength: 0 }])!.id, 3);
  assert.equal(pickSpotlight([{ q: null, strength: 1 }]), null);
});
test("chỉ hỏi lại trận đang trong giờ", () => {
  const at = "2026-12-28T12:00:00Z", t = Date.parse(at), h = 3_600_000;
  assert.deepEqual([inWindow({ at, st: "scheduled" }, t + h), inWindow({ at, st: "finished" }, t + h), inWindow({ at, st: "scheduled" }, t - h), inWindow({ at, st: "live" }, t + 9 * h)], [true, false, false, false]);
});
test("chấm trận luân lưu: môn có hoà tính là hoà", () => {
  assert.deepEqual([hit({ st: "finished", s: [1, 1], n: { pen: [2, 4] }, q: [0.2, 0.5, 0.3] }), hit({ st: "finished", s: [1, 1], n: { pen: [2, 4] }, q: [0.2, 0.3, 0.5] }), hit({ st: "finished", s: [80, 90], n: null, q: [0.3, 0, 0.7] }), hit({ st: "finished", s: [1, 0], n: null, q: null })], [true, false, true, null]);
});
