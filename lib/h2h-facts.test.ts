import assert from "node:assert/strict";
import { test } from "node:test";
import { h2hFacts, h2hText } from "./h2h-facts.ts";

// Đội 1 là chủ nhà của trận đang xem. Mỗi dòng: [năm, chủ nhà, khách, tỉ số].
const meet = (rows: [number, number, number, number, number][]) => rows.map(([y, h, a, hs, as]) => ({ played_on: `${y}-03-01`, home_team_id: h, away_team_id: a, home_score: hs, away_score: as }));

test("chuỗi không thua và sân nhà: chỉ kể sân nhà khi nó khác chuỗi chung", () => {
  // Mới nhất trước: 2026 thắng sân khách, 2025 hoà sân nhà, 2024 thắng sân nhà, 2023 thua sân khách, 2022 thắng sân nhà.
  const facts = h2hFacts(meet([[2022, 1, 2, 2, 0], [2023, 2, 1, 3, 1], [2024, 1, 2, 1, 0], [2025, 1, 2, 1, 1], [2026, 2, 1, 0, 2]]), 1);
  assert.deepEqual(facts[0], { kind: "unbeaten", team: "home", length: 3 });
  // Chuỗi trên sân nhà cũng dài 3, trùng chuỗi chung, nên không kể lại.
  assert.ok(!facts.some((f) => f.kind === "fortress"));
  // Thêm một trận thua sân khách mới nhất: chuỗi chung đứt, chuỗi sân nhà vẫn còn nên được kể.
  const broken = h2hFacts(meet([[2022, 1, 2, 2, 0], [2024, 1, 2, 1, 0], [2025, 1, 2, 1, 1], [2026, 2, 1, 2, 0]]), 1);
  assert.deepEqual(broken.filter((f) => f.kind !== "goals" && f.kind !== "both_scored"), [{ kind: "fortress", length: 3 }]);
  const goals = facts.find((f) => f.kind === "goals")!;
  assert.ok(goals.kind === "goals" && Math.abs(goals.mean - 11 / 5) < 1e-9 && goals.of === 5);
});

test("đội khách đang trên cơ; cả hai cùng ghi bàn chỉ kể khi rất thường hoặc rất hiếm", () => {
  const facts = h2hFacts(meet([[2023, 1, 2, 1, 2], [2024, 2, 1, 2, 1], [2025, 1, 2, 1, 1], [2026, 2, 1, 3, 1]]), 1);
  assert.deepEqual(facts[0], { kind: "unbeaten", team: "away", length: 4 });
  assert.deepEqual(facts.find((f) => f.kind === "both_scored"), { kind: "both_scored", count: 4, of: 4 });
  assert.deepEqual(h2hText("vi", facts.slice(0, 2), { home: "Fulham", away: "Arsenal" }), ["Arsenal không thua Fulham trong 4 lần gặp gần nhất ở giải.", "Cả hai đội cùng ghi bàn ở 4 trong 4 lần gặp gần nhất."]);
});

test("ít lần gặp thì không nói gì; toàn hoà thì không bên nào được kể là trên cơ", () => {
  assert.deepEqual(h2hFacts(meet([[2025, 1, 2, 1, 0], [2026, 2, 1, 0, 1]]), 1), []);
  const draws = h2hFacts(meet([[2023, 1, 2, 0, 0], [2024, 2, 1, 1, 1], [2025, 1, 2, 0, 0]]), 1);
  assert.ok(!draws.some((f) => f.kind === "unbeaten"));
});
