import assert from "node:assert/strict";
import { test } from "node:test";
import { pointDaysAgo, rangePosition, volatility } from "./stats.ts";

// Chuỗi giả.
const day = (k: number) => new Date(Date.UTC(2026, 0, 1) + k * 86_400_000).toISOString().slice(0, 10);
const series = (values: number[]) => values.map((value, k) => ({ period: day(k), value }));

test("vị trí trong giai đoạn: cực trị, phần trăm, và chuỗi quá ngắn", () => {
  const r = rangePosition(series([5, 1, 9, 9, 3, 4, 2, 8, 6, 7, 5, 6]))!;
  assert.deepEqual([r.min.value, r.min.period, r.max.value, r.max.period], [1, day(1), 9, day(3)]);
  assert.equal(r.percentile, (6 + 1 / 2) / 11); // 6 kỳ thấp hơn 6, một kỳ bằng
  assert.equal(rangePosition(series([1, 2, 3]))!, null);
  assert.equal(rangePosition(series(Array.from({ length: 12 }, (_, k) => k)))!.percentile, 1);
  assert.equal(rangePosition(series(Array.from({ length: 12 }, () => 4)))!.percentile, 0.5);
});

test("độ biến động: chuỗi phẳng bằng 0, chuỗi dao động đều tính đúng, từ chối chuỗi ngắn hoặc không dương", () => {
  assert.equal(volatility(series(Array.from({ length: 100 }, () => 1.1)))!.annual, 0);
  const zig = volatility(series(Array.from({ length: 121 }, (_, k) => (k % 2 ? 1.01 : 1))))!;
  // Thay đổi log luân phiên ±ln(1,01): độ lệch chuẩn mẫu xấp xỉ ln(1,01).
  assert.ok(Math.abs(zig.daily - Math.log(1.01)) < 2e-4);
  assert.ok(Math.abs(zig.annual - zig.daily * Math.sqrt(252)) < 1e-12);
  assert.ok(Math.abs(zig.history_annual - zig.annual) < 3e-3);
  assert.equal(volatility(series(Array.from({ length: 50 }, () => 1))), null);
  assert.equal(volatility(series(Array.from({ length: 100 }, (_, k) => k - 5))), null);
});

test("kỳ cách đây N ngày: lấy kỳ gần nhất phía trước, bỏ khi thiếu dữ liệu", () => {
  const s = series(Array.from({ length: 100 }, (_, k) => k));
  assert.equal(pointDaysAgo(s, 30, 10)!.value, 69);
  const holes = [...s.slice(0, 40), ...s.slice(95)];
  assert.equal(pointDaysAgo(holes, 30, 10), null);
  assert.equal(pointDaysAgo(holes, 60, 10)!.value, 39);
  assert.equal(pointDaysAgo(s, 400, 10), null);
});
