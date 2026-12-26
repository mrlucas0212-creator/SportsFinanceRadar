import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeProbabilities, scoreModel, topScorelines } from "../packages/engine/core/poisson.ts";
import { scenarioRows, scenarios, scoreGrid } from "./score-grid.ts";

const lock = (home: number, away: number, rho: number) => {
  const m = scoreModel(home, away, rho);
  return { model: m, locked: { p_draw: outcomeProbabilities(m).p_draw, expected: { home, away }, scoreline: topScorelines(m, 3) } };
};

test("dựng lại đúng bảng tỉ số từ bản khoá, với nhiều cặp bàn kỳ vọng và hệ số", () => {
  for (const [h, a, rho] of [[1.6, 1.1, -0.044], [2.4, 0.7, -0.044], [0.9, 1.9, 0], [1.3, 1.3, 0.08], [3.1, 0.5, -0.1]] as const) {
    const { model, locked } = lock(h, a, rho);
    const grid = scoreGrid(locked)!;
    assert.ok(grid, `${h}-${a}`);
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 5; j++) assert.ok(Math.abs(grid.cells[i]![j]! - model.p[i * model.size + j]!) < 1e-4, `${h}-${a} ô ${i}-${j}`);
    const top = topScorelines(model, 1)[0]!;
    assert.deepEqual(grid.best, { home: top.home, away: top.away });
    assert.ok(Math.abs(grid.cells.flat().reduce((x, y) => x + y, 0) + grid.beyond - 1) < 1e-9);
  }
});

test("bản khoá không khớp Radar AI này thì không vẽ", () => {
  const { locked } = lock(1.6, 1.1, -0.05);
  assert.equal(scoreGrid({ ...locked, p_draw: 0.6 }), null);
  assert.equal(scoreGrid({ ...locked, scoreline: [{ home: 1, away: 1, p: 0.3 }] }), null);
  assert.equal(scoreGrid({ ...locked, expected: { home: 0, away: 1 } }), null);
});

test("kịch bản trận: khớp với ba xác suất thắng, hoà, thua và với công thức cả hai cùng ghi bàn", () => {
  const { model, locked } = lock(1.8, 1.0, -0.05);
  const grid = scoreGrid(locked, 8)!;
  const s = scenarios(grid);
  const p = outcomeProbabilities(model);
  // Thắng một bàn + thắng từ hai bàn của mỗi bên phải cộng lại thành xác suất không hoà.
  assert.ok(Math.abs(s.one_goal + s.home_by_two + s.away_by_two - (1 - p.p_draw)) < 0.002);
  assert.ok(s.home_by_two > s.away_by_two);
  assert.ok(Math.abs(s.goalless - model.p[0]!) < 1e-12);
  assert.ok(s.both_score > 0.4 && s.both_score < 0.65);
  const rows = scenarioRows("vi", s, { home: "Arsenal", away: "Fulham" });
  assert.equal(rows.length, 5);
  // Xếp từ dễ xảy ra nhất.
  assert.deepEqual(rows.map((r) => r.p), [...rows.map((r) => r.p)].sort((a, b) => b - a));
  assert.ok(rows.some((r) => r.label === "Arsenal thắng cách biệt từ hai bàn"));
  assert.equal(scenarioRows("en", { ...s, goalless: 0.004 }, { home: "A", away: "B" }).length, 4);
});
