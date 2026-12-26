import assert from "node:assert/strict";
import { test } from "node:test";
import { chancesOf, FED_TEXT, type ChanceRow } from "./fed-view.ts";

// Số giả.
const row = (move: -1 | 0 | 1, probability: number, as_of = "2030-01-10T17:00:00Z"): ChanceRow => ({ move, probability, as_of, cause: { baseline: 0.3, upper: 2.25 } });
const rows = [row(1, 0.3), row(-1, 0.1), row(0, 0.6)];

test("xếp giảm, giữ, tăng; chỉ lấy lần khoá đầu; thiếu dòng thì không hiện", () => {
  const c = chancesOf([...rows, row(0, 0.9, "2030-01-11T17:00:00Z")])!;
  assert.deepEqual(c.chances.map((x) => [x.move, x.p]), [[-1, 0.1], [0, 0.6], [1, 0.3]]);
  assert.deepEqual([c.locked_at, c.upper], ["2030-01-10T17:00:00Z", 2.25]);
  assert.equal(chancesOf(rows.slice(0, 2)), null);
  assert.equal(chancesOf([]), null);
});

test("câu dẫn nêu đủ ba khả năng, từ cao xuống thấp", () => {
  const { chances } = chancesOf(rows)!;
  assert.equal(FED_TEXT.vi.lead(chances), "Khả năng cao nhất theo Radar AI: Fed giữ nguyên lãi suất, 60%. Khả năng tăng là 30%, giảm là 10%.");
  assert.equal(FED_TEXT.en.lead(chances), "Radar AI's most likely outcome is no change, at 60%. It puts a rise at 30% and a cut at 10%.");
  assert.equal(FED_TEXT.vi.result(1, 2.5), "Kết quả: tăng (cận trên 2,50%)");
});

test("luôn nói giới hạn và không khuyên đầu tư", () => {
  assert.match(FED_TEXT.vi.limits, /chỉ dựa vào các quyết định trước đây/);
  assert.match(FED_TEXT.en.limits, /only at the Fed's own past decisions/);
  assert.match(FED_TEXT.vi.advice, /Không phải khuyến nghị đầu tư/);
});
