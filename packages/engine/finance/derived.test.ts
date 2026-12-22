import assert from "node:assert/strict";
import { test } from "node:test";
import { realRate } from "./derived.ts";

// Số giả.
const days = (month: string, n: number, value: number, start = 1) => Array.from({ length: n }, (_, k) => ({ period: `${month}-${String(k + start).padStart(2, "0")}`, value }));

test("lãi suất thực: trung bình tháng trừ lạm phát cùng tháng; bỏ tháng thiếu ngày hoặc thiếu lạm phát", () => {
  const rate = [...days("2026-01", 20, 4), ...days("2026-02", 10, 4), ...days("2026-02", 10, 5, 11), ...days("2026-03", 4, 5), ...days("2026-04", 20, 5)];
  const inflation = [{ period: "2026-01-01", value: 3 }, { period: "2026-02-01", value: 2.5 }, { period: "2026-03-01", value: 2 }];
  assert.deepEqual(realRate(rate, inflation), [{ period: "2026-01-01", value: 1 }, { period: "2026-02-01", value: 2 }]);
  assert.deepEqual(realRate([], inflation), []);
});
