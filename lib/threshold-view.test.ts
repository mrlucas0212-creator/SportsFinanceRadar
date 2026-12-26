import assert from "node:assert/strict";
import { test } from "node:test";
import { likelyRange, marksOf, placeOf, THRESHOLD_TEXT, type HistoryRow } from "./threshold-view.ts";

// Con số giả.
const row = (threshold: number, probability: number, as_of: string, period: string): HistoryRow => ({ threshold, probability, as_of, period });
const rows = [row(1.07, 0.6, "2027-01-05T17:00:00Z", "2027-01-05"), row(1.06, 0.9, "2027-01-05T17:00:00Z", "2027-01-05"), row(1.08, 0.3, "2027-01-05T17:00:00Z", "2027-01-05"),
  row(1.06, 0.8, "2027-01-04T17:00:00Z", "2027-01-04"), row(1.07, 0.5, "2027-01-04T17:00:00Z", "2027-01-04"), row(1.08, 0.2, "2027-01-04T17:00:00Z", "2027-01-04")];

test("lần đầu để chấm, lần cuối để hiện, mốc cao đứng trên", () => {
  const m = marksOf(rows)!;
  assert.deepEqual(m.marks, [{ threshold: 1.08, first: 0.2, now: 0.3 }, { threshold: 1.07, first: 0.5, now: 0.6 }, { threshold: 1.06, first: 0.8, now: 0.9 }]);
  assert.deepEqual([m.locked_at, m.period], ["2027-01-04T17:00:00Z", "2027-01-05"]);
  assert.equal(marksOf([]), null);
});

test("khoảng dễ xảy ra là khoảng hẹp nhất đủ xác suất", () => {
  const { marks } = marksOf(rows)!;
  const r = likelyRange(marks, 0.5)!;
  assert.deepEqual([r.low, r.high], [1.06, 1.08]);
  assert.equal(likelyRange(marks, 0.7), null);
  assert.deepEqual([likelyRange(marks, 0.3)!.low, likelyRange(marks, 0.3)!.high], [1.06, 1.07]);
});

test("dòng hiện tại nằm đúng chỗ, kể cả ngoài dải mốc", () => {
  const { marks } = marksOf(rows)!;
  assert.deepEqual([1.075, 1.07, 1.2, 1].map((v) => placeOf(marks, v)), [1, 2, 0, 3]);
});

test("chữ hai thứ tiếng đọc được", () => {
  assert.equal(THRESHOLD_TEXT.vi.lead({ low: 1.05, high: 1.09, p: 0.7 }, "2027-01-29"), "Radar AI cho 70% khả năng tỉ giá ngày 29/01/2027 nằm trong khoảng 1,05–1,09.");
  assert.match(THRESHOLD_TEXT.en.lead({ low: 1.05, high: 1.09, p: 0.7 }, "2027-01-29"), /between 1\.05 and 1\.09/);
});
