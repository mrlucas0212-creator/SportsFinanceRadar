import assert from "node:assert/strict";
import { test } from "node:test";
import { financeAlternates, formatPeriod, formatValue, linePath, niceTicks, pointYearAgo, withUnit, yearOnYear } from "./indicator-view.ts";

test("so với cùng kỳ: thiếu một kỳ thì bỏ, không nội suy", () => {
  const out = yearOnYear([
    { period: "2025-01-01", value: 100 }, { period: "2025-03-01", value: 200 },
    { period: "2026-01-01", value: 103 }, { period: "2026-02-01", value: 104 }, { period: "2026-03-01", value: 198 },
  ]);
  assert.deepEqual(out.map((p) => [p.period, Math.round(p.value * 100) / 100]), [["2026-01-01", 3], ["2026-03-01", -1]]);
});

test("giá trị năm trước lấy ngày liền trước nếu rơi vào ngày nghỉ, xa quá thì không có", () => {
  const last = { period: "2027-01-05", value: 9 };
  assert.equal(pointYearAgo([{ period: "2026-01-02", value: 4 }, { period: "2026-01-06", value: 5 }, last], 10)?.value, 4);
  assert.equal(pointYearAgo([{ period: "2025-11-02", value: 4 }, last], 10), null);
});

test("mốc trục tròn và phủ hết dữ liệu", () => {
  assert.deepEqual(niceTicks(2.3, 3.8), [2, 2.5, 3, 3.5, 4]);
  for (const [a, b] of [[4.14, 4.14], [0, 0], [-1.2, 0.3], [1.0704, 1.0711]] as const) {
    const t = niceTicks(a, b);
    assert.ok(t[0]! <= a && t.at(-1)! >= b && t.length >= 2 && t.length <= 7, String(t));
  }
});

test("cách viết số và kỳ theo ngôn ngữ", () => {
  assert.equal(withUnit(4.1, { unit: "%", decimals: 2 }, "vi"), "4,10%");
  assert.equal(withUnit(1.0707, { unit: "USD", decimals: 4 }, "en"), "1.0707 USD");
  assert.equal(formatValue(-0.001, 1, "en"), "0.0");
  assert.equal(formatPeriod("2026-11-01", "monthly", "vi"), "tháng 11/2026");
  assert.equal(formatPeriod("2026-11-01", "monthly", "en"), "November 2026");
  assert.equal(formatPeriod("2026-12-18", "daily", "vi"), "18/12/2026");
  assert.equal(financeAlternates("en", { slug_vi: "a", slug_en: "b" }).languages.vi, "/vi/tai-chinh/a");
});

test("đường biểu đồ đứt ở chỗ thiếu số, kỳ đứng lẻ được vẽ chấm", () => {
  const months = ["2026-01-01", "2026-02-01", "2026-04-01", "2026-06-01"].map((period, i) => ({ period, value: i }));
  const { d, alone, x, y } = linePath(months, "monthly", 0, 3);
  assert.equal(d.match(/M/g)!.length, 3);
  assert.deepEqual(alone, [2, 3]);
  assert.deepEqual([x(0), x(3), y(0), y(3)], [0, 100, 100, 0]);
  assert.ok(!linePath(months.map((m) => ({ ...m, value: 5 })), "monthly", 5, 5).d.includes("NaN"), "chuỗi phẳng không chia cho 0");
});
