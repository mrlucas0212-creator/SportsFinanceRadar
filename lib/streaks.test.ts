import assert from "node:assert/strict";
import { test } from "node:test";
import { currentRuns, runText } from "./streaks.ts";

// Đội 1 đá sân nhà mọi trận; tỉ số liệt kê từ cũ tới mới.
const season = (scores: [number, number][]) => scores.map(([h, a], k) => ({ kickoff_at: `2026-09-${String(k + 1).padStart(2, "0")}T12:00:00Z`, home_team_id: 1, away_team_id: 2, home_score: h, away_score: a }));

test("chuỗi thắng: kể chuỗi thắng, không lặp lại bằng chuỗi bất bại cùng độ dài", () => {
  const runs = currentRuns(season([[0, 1], [2, 1], [1, 0], [3, 0]]), 1);
  assert.deepEqual(runs, [{ kind: "wins", length: 3 }]);
});

test("bất bại dài hơn hẳn chuỗi thắng thì kể cả hai; chuỗi sạch lưới bị giới hạn hai câu cắt", () => {
  const runs = currentRuns(season([[0, 2], [1, 1], [0, 0], [2, 2], [1, 0], [2, 0], [1, 0]]), 1);
  assert.deepEqual(runs, [{ kind: "wins", length: 3 }, { kind: "unbeaten", length: 6 }]);
});

test("đội khách: thua ba trận liền, tịt ngòi ba trận", () => {
  const runs = currentRuns(season([[0, 1], [1, 0], [2, 0], [1, 0]]), 2);
  assert.deepEqual(runs, [{ kind: "losses", length: 3 }, { kind: "blank", length: 3 }]);
});

test("chuỗi ngắn và trận chưa đá không được kể", () => {
  assert.deepEqual(currentRuns(season([[1, 0], [1, 0]]), 1), []);
  const pending = [...season([[1, 0], [1, 0], [1, 0]]), { kickoff_at: "2026-10-01T12:00:00Z", home_team_id: 1, away_team_id: 2, home_score: null, away_score: null }];
  assert.equal(currentRuns(pending, 1)[0]!.length, 3);
});

test("câu chữ hai ngôn ngữ", () => {
  assert.deepEqual(runText("vi", "Arsenal", [{ kind: "unbeaten", length: 7 }]), ["Arsenal bất bại 7 trận gần nhất ở giải."]);
  assert.deepEqual(runText("en", "Arsenal", [{ kind: "clean", length: 3 }]), ["Arsenal have kept 3 league clean sheets in a row."]);
});
