import assert from "node:assert/strict";
import { test } from "node:test";
import { movers, rankRows, ratingSeries, signed, summaryText, thresholds } from "./summary-view.ts";

// Mọi con số ở đây là giả.
const points = Array.from({ length: 20 }, (_, k) => ({ rank: k + 1, mean: 90 - k * 3, p10: 86 - k * 3, p50: 90 - k * 3, p90: 94 - k * 3 }));
const slots = [{ label_key: "title", from_rank: 1, to_rank: 1 }, { label_key: "top4", from_rank: 1, to_rank: 4 }, { label_key: "relegation", from_rank: 18, to_rank: 20 }];

test("mốc điểm lấy đúng hạng chốt của từng mục tiêu", () => {
  assert.deepEqual(thresholds(points, slots).map((t) => [t.kind, t.rank, t.typical, t.low, t.high]), [["title", 1, 90, 86, 94], ["top4", 4, 81, 77, 85], ["safety", 17, 42, 38, 46]]);
  assert.deepEqual(thresholds(points, [slots[0]!]).map((t) => t.kind), ["title"]);
  assert.deepEqual(thresholds([], slots), []);
});

test("phân bố thứ hạng: kỳ vọng, hạng dễ nhất, khoảng 80%", () => {
  const rows = rankRows([{ team_id: 2, ranks: [0.05, 0.15, 0.6, 0.2] }, { team_id: 1, ranks: [0.9, 0.1, 0, 0] }, { team_id: 3, ranks: [0, 0, 0, 1] }]);
  assert.deepEqual(rows.map((r) => r.team_id), [1, 2, 3]);
  assert.deepEqual([rows[1]!.likely, rows[1]!.low, rows[1]!.high], [3, 2, 4]);
  assert.deepEqual([rows[0]!.low, rows[0]!.high, rows[2]!.low, rows[2]!.high], [1, 1, 4, 4]);
});

test("ai lên ai xuống: so với mốc cách ít nhất sáu ngày; chuỗi biểu đồ mỗi ngày một điểm", () => {
  const p = (team_id: number, day: number, rating: number, hour = 0) => ({ team_id, as_of: new Date(Date.UTC(2026, 11, day, hour)).toISOString(), rating, rank: 1 });
  const all = [p(1, 1, 1500), p(1, 8, 1510), p(1, 12, 1520), p(1, 15, 1540), p(2, 1, 1600), p(2, 15, 1570), p(3, 14, 1400), p(3, 15, 1450)];
  const m = movers(all);
  assert.deepEqual(m.map((x) => [x.team_id, x.change]), [[1, 30], [2, -30]]); // đội 3 chưa có mốc đủ cũ
  assert.equal(m[0]!.since.slice(0, 10), "2026-12-08");
  assert.deepEqual(ratingSeries([p(1, 2, 1500, 3), p(1, 1, 1490), p(1, 2, 1505, 20)]), [{ period: "2026-12-01", value: 1490 }, { period: "2026-12-02", value: 1505 }]);
  assert.deepEqual(ratingSeries([p(1, 1, 1490), p(1, 20, 1500)]).map((x) => [x.period.slice(8), x.value]), [["01", 1490], ["08", 1490], ["15", 1490], ["20", 1500]]);
});

test("chữ: dấu, số thứ tự tiếng Anh, khoảng trùng nhau", () => {
  assert.deepEqual([signed(12.4, "vi"), signed(-7.6, "en"), signed(0.2, "vi")], ["+12", "−8", "0"]);
  assert.equal(summaryText("en").threshold.top4(4), "Team finishing 4th (last top-four place)");
  assert.equal(summaryText("en").cell("A", 22, "3%"), "A finishing 22nd: 3%");
  assert.equal(summaryText("en").cell("A", 11, "3%"), "A finishing 11th: 3%");
  assert.equal(summaryText("vi").range(40, 40), "gần như chắc chắn 40");
});

test("giải có trận tranh suất trụ hạng: mốc an toàn lùi lên một bậc", () => {
  const points = [14, 15, 16, 17].map((rank) => ({ rank, mean: 50 - rank, p10: 45 - rank, p50: 50 - rank, p90: 55 - rank }));
  const slots = [{ label_key: "relegation", from_rank: 17, to_rank: 18 }];
  assert.deepEqual(thresholds(points, slots).map((t) => [t.kind, t.rank]), [["safety", 16]]);
  assert.deepEqual(thresholds(points, slots, 16).map((t) => [t.kind, t.rank]), [["safety", 15]]);
  assert.deepEqual(thresholds(points, slots, 12).map((t) => [t.kind, t.rank]), [["safety", 16]]);
});
