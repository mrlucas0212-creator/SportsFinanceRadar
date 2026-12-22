import assert from "node:assert/strict";
import { test } from "node:test";
import { createRng } from "../core/rng.ts";
import { thresholdProbabilities } from "./threshold.ts";

// Chuỗi giả lập, không phải giá thật.
const random = createRng(3);
const values = [100];
for (let i = 0; i < 400; i++) values.push(values.at(-1)! * Math.exp(random() < 0.5 ? 0.01 : -0.01));
const last = values.at(-1)!;
const input = { values, horizon: 20, thresholds: [last * 0.9, last * 0.97, last, last * 1.03, last * 1.1], window: 250, seed: 1, iterations: 20_000 };

test("xác suất giảm dần theo ngưỡng và khớp phân phối đã biết", () => {
  const p = thresholdProbabilities(input).map((x) => x.p_above);
  for (let i = 1; i < p.length; i++) assert.ok(p[i]! < p[i - 1]!);
  // Độ lệch 20 ngày ≈ 0,01·√20 = 4,5%; cao hơn 3% tương ứng khoảng 0,66 độ lệch, tức khoảng 25%.
  assert.ok(Math.abs(p[3]! - 0.25) < 0.05, String(p[3]));
});

test("lặp lại được và từ chối đầu vào thiếu", () => {
  assert.deepEqual(thresholdProbabilities(input), thresholdProbabilities(input));
  assert.throws(() => thresholdProbabilities({ ...input, values: values.slice(0, 50) }));
  assert.throws(() => thresholdProbabilities({ ...input, values: [...values, 0] }));
  assert.throws(() => thresholdProbabilities({ ...input, horizon: 0 }));
});
