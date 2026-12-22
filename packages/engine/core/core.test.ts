import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalJson, hashInputs, sealResult } from "./result.ts";
import { createRng } from "./rng.ts";

const take = (seed: number, n: number) => Array.from({ length: n }, createRng(seed));

test("cùng hạt giống cho cùng chuỗi, khác hạt giống cho chuỗi khác", () => {
  assert.deepEqual(take(2027, 1000), take(2027, 1000));
  assert.notDeepEqual(take(2027, 10), take(2028, 10));
});

test("số ngẫu nhiên nằm trong [0, 1) và phân bố đều", () => {
  const xs = take(1, 100_000);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.ok(Math.abs(xs.reduce((a, b) => a + b) / xs.length - 0.5) < 0.01);
});

test("từ chối hạt giống không hợp lệ", () => {
  for (const seed of [-1, 1.5, NaN, 2 ** 32]) assert.throws(() => createRng(seed));
});

test("mã băm đầu vào không phụ thuộc thứ tự khoá", async () => {
  assert.equal(await hashInputs({ a: 1, b: [2, { c: 3, d: null }] }), await hashInputs({ b: [2, { d: null, c: 3 }], a: 1 }));
  assert.notEqual(await hashInputs({ a: 1 }), await hashInputs({ a: 2 }));
  // SHA-256 của chuỗi "{}", đối chiếu được bằng sha256sum.
  assert.equal(await hashInputs({}), "44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a");
});

test("từ chối số không hữu hạn", () => {
  assert.throws(() => canonicalJson({ a: NaN }));
});

test("kết quả đóng gói mang đủ phiên bản, hạt giống và mã băm", async () => {
  const meta = { engine: "season_sim", version: "v1", seed: 7, computed_at: "2026-12-22T00:00:00Z" };
  assert.deepEqual(await sealResult(meta, { x: 1 }, "kq"), { ...meta, inputs_hash: await hashInputs({ x: 1 }), result: "kq" });
});
