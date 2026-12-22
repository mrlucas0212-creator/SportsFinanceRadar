import assert from "node:assert/strict";
import { test } from "node:test";
import { earlierPoints, indicatorContext } from "./indicator-stats.ts";

// Chuỗi giả.
const day = (k: number) => new Date(Date.UTC(2026, 0, 1) + k * 86_400_000).toISOString().slice(0, 10);
const fx = Array.from({ length: 120 }, (_, k) => ({ period: day(k), value: 1.1 + 0.02 * Math.sin(k / 5) + (k > 90 ? 0.0001 * (k % 2) : 0.004 * (k % 2)) }));

test("chuỗi tỉ giá: có khoảng, vị trí và độ biến động; chuỗi phần trăm thì không có độ biến động", () => {
  const c = indicatorContext(fx, { unit: "USD", decimals: 4, frequency: "daily" }, "vi")!;
  assert.equal(c.sentences.length, 3);
  assert.match(c.sentences[0]!, /^Từ .+ tới nay, mức thấp nhất là 1,0\d+ USD \(.+\) và cao nhất là 1,1\d+ USD/);
  assert.match(c.sentences[1]!, /cao hơn \d+% số kỳ/);
  assert.match(c.sentences[2]!, /yên ắng hơn thường lệ\.$/);
  const rate = indicatorContext(fx.map((p) => ({ ...p, value: p.value * 3 })), { unit: "%", decimals: 2, frequency: "daily" }, "en")!;
  assert.equal(rate.sentences.length, 2);
  assert.match(rate.sentences[0]!, /^Since .+, the low was 3\.\d\d% \(.+\) and the high was 3\.\d\d%/);
});

test("cực trị và chuỗi không đủ dữ liệu", () => {
  const up = Array.from({ length: 14 }, (_, k) => ({ period: `2025-${String(k + 1).padStart(2, "0")}`.replace("2025-13", "2026-01").replace("2025-14", "2026-02"), value: k }));
  assert.equal(indicatorContext(up, { unit: "%", decimals: 1, frequency: "monthly" }, "vi")!.sentences[1], "Mức hiện tại là cao nhất của giai đoạn đó.");
  assert.equal(indicatorContext(up.slice(0, 5), { unit: "%", decimals: 1, frequency: "monthly" }, "vi"), null);
  assert.equal(indicatorContext(up.map((p) => ({ ...p, value: 2 })), { unit: "%", decimals: 1, frequency: "monthly" }, "vi"), null);
});

test("mốc một tháng và ba tháng chỉ cho chuỗi theo ngày", () => {
  assert.deepEqual(earlierPoints(fx, { frequency: "daily" }, 10).map((p) => p.period), [day(89), day(28)]);
  assert.deepEqual(earlierPoints(fx, { frequency: "monthly" }, 45), []);
});
