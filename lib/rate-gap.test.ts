import assert from "node:assert/strict";
import { test } from "node:test";
import { GAP_TEXT, gapStory, GAPS, rateGap, readGap } from "./rate-gap.ts";

// Số giả.
const p = (period: string, value: number) => ({ period, value });
const us = [p("2029-01-10", 3), p("2030-01-10", 3.5), p("2030-01-11", 9)], euro = [p("2029-01-10", 1), p("2030-01-09", 2), p("2030-01-10", 2)];

test("chỉ trừ ở ngày có cả hai số", () => {
  assert.deepEqual(rateGap(us, euro), [p("2029-01-10", 2), p("2030-01-10", 1.5)]);
});

test("so với một năm trước bằng đúng hai thời điểm; thiếu số cũ thì chỉ nói hiện tại", () => {
  const s = gapStory(us, euro, [p("2029-01-08", 1), p("2030-01-10", 0.9), p("2030-01-11", 5)])!;
  assert.deepEqual([s.gap, s.past?.gap, s.past?.pair], [1.5, 2, { from: 1, to: 0.9 }]);
  assert.match(GAP_TEXT.vi.change(s)!, /nghiêng thêm 0,50 điểm về phía đồng euro, còn EUR\/USD giảm 10,0%\. Tỉ giá đi ngược/);
  assert.match(GAP_TEXT.en.change(s)!, /0\.50 points in the euro's favor, while EUR\/USD fell 10\.0%\. That is the opposite/);
  const short = gapStory(us, euro, [p("2030-01-10", 0.9)])!;
  assert.equal(short.past, null);
  assert.equal(GAP_TEXT.vi.change(short), null);
  assert.equal(gapStory(us, [], []), null);
});

test("đổi quá ít thì không kết luận đúng hay ngược", () => {
  const read = (from: number, to: number, gap: number) => readGap({ period: "2029-01-10", gap: 1, pair: { from, to } }, gap);
  assert.deepEqual([read(1, 0.9, 1.05).textbook, read(1, 1.001, 2).textbook, read(1, 0.9, 2).textbook, read(1, 1.1, 2).textbook], [null, null, true, false]);
});

test("mỗi chênh lệch có đủ chữ hai ngôn ngữ và nói đúng bên nào cao hơn", () => {
  const s = gapStory([p("2030-01-10", 4.8)], [p("2030-01-10", 3)], [])!;
  assert.match(GAP_TEXT.vi.yields.now(s), /của Mỹ là 4,80%, của khu vực đồng euro là 3,00%\. Mỹ cao hơn 1,80 điểm/);
  assert.match(GAP_TEXT.en.yields.now(gapStory([p("2030-01-10", 2)], [p("2030-01-10", 3)], [])!), /The euro area yield is 1\.00 percentage points higher/);
  for (const g of GAPS) for (const l of ["vi", "en"] as const) assert.ok(GAP_TEXT[l][g.key].title && GAP_TEXT[l][g.key].measured && GAP_TEXT[l][g.key].link);
});
