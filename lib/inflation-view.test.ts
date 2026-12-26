import assert from "node:assert/strict";
import { test } from "node:test";
import { INFLATION_TEXT, nextInflation, signed } from "./inflation-view.ts";

const level = [{ period: "2025-11-01", value: 200 }, { period: "2025-12-01", value: 201 }, { period: "2026-10-01", value: 207 }, { period: "2026-11-01", value: 208 }];

test("kỳ tới: chỉ thiếu mức tăng của một tháng", () => {
  const n = nextInflation(level)!;
  assert.equal(n.period, "2026-12-01");
  assert.ok(Math.abs(n.latest - 4) < 1e-9 && Math.abs(n.leaving - 0.5) < 1e-9);
  // Giá tăng đúng bằng tháng rời đi thì lạm phát giữ nguyên.
  assert.ok(Math.abs((208 * 1.005) / 201 - 1.04) < 1e-9);
  assert.equal(n.cases.find((c) => c.pace === 0)!.rate.toFixed(2), "3.48");
  assert.ok(n.cases.every((c, i) => i === 0 || c.rate > n.cases[i - 1]!.rate));
});
test("kỳ tới qua năm mới, và thiếu tháng thì không tính", () => {
  assert.equal(nextInflation([{ period: "2025-12-01", value: 1 }, { period: "2026-01-01", value: 1 }, { period: "2026-12-01", value: 1 }])!.period, "2027-01-01");
  assert.equal(nextInflation(level.filter((p) => p.period !== "2025-12-01")), null);
  assert.equal(nextInflation([]), null);
});
test("câu chữ nói đúng chiều của tháng rời đi, không viết −0", () => {
  const n = nextInflation(level)!;
  assert.match(INFLATION_TEXT.vi.leaving(n), /tăng 0,5%/);
  assert.match(INFLATION_TEXT.en.leaving({ ...n, leaving: -0.3 }), /fell 0\.3%/);
  assert.match(INFLATION_TEXT.vi.leaving({ ...n, leaving: -0.02 }), /gần như đứng yên/);
  assert.equal(signed(-0.02, 1, "vi"), "0,0%");
  assert.equal(signed(-0.2, 1, "vi"), "−0,2%");
});
