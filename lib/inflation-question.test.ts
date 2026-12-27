import assert from "node:assert/strict";
import { test } from "node:test";
import { INFLATION_QUESTION_TEXT, levelsOf, type LevelRow } from "./inflation-question.ts";

// Số giả.
const row = (threshold: number, probability: number, baseline: number): LevelRow => ({ threshold, probability, as_of: "2030-01-10T17:00:00Z", cause: { baseline, latest: 2.3 } });
const rows = [row(2.4, 0.25, 0.4), row(2.2, 0.8, 0.7), row(2.3, 0.6, 0.55)];

test("gộp mốc thành tăng, giữ, giảm; cộng lại bằng 1", () => {
  const o = levelsOf(rows)!;
  assert.deepEqual(o.levels.map((l) => l.level), [2.2, 2.3, 2.4]);
  assert.deepEqual(o.ways.map((w) => [w.way, Number(w.p.toFixed(6)), Number(w.base.toFixed(6))]), [["up", 0.25, 0.4], ["same", 0.35, 0.15], ["down", 0.4, 0.45]]);
  assert.equal(levelsOf(rows.slice(1)), null, "thiếu mốc kế trên");
  assert.equal(levelsOf([]), null);
});

test("câu dẫn và giới hạn", () => {
  const { ways } = levelsOf(rows)!;
  assert.equal(INFLATION_QUESTION_TEXT.vi.lead(ways), "Khả năng cao nhất theo Radar AI: lạm phát giảm, 40%. Khả năng giữ nguyên là 35%, tăng là 25%.");
  assert.equal(INFLATION_QUESTION_TEXT.en.lead(ways), "Radar AI's most likely outcome is a fall, at 40%. It puts no change at 35% and a rise at 25%.");
  assert.match(INFLATION_QUESTION_TEXT.vi.advice, /Không phải khuyến nghị đầu tư/);
});
