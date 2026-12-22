import assert from "node:assert/strict";
import { test } from "node:test";
import { nextRound, rankByStakes, stakeLines, stakePercent, stakesText, type Stake } from "./stakes-view.ts";

// Đội và con số là giả.
const row = (over: Partial<Stake>): Stake => ({ match_id: 1, team_id: 10, kind: "title", p_if_home: 0.4, p_if_draw: 0.3, p_if_away: 0.2, n_home: 4000, n_draw: 2500, n_away: 3500, ...over });

test("nhìn từ phía từng đội: chủ nhà thắng là thua của đội khách", () => {
  const lines = stakeLines([row({}), row({ team_id: 20, kind: "relegation", p_if_home: 0.3, p_if_draw: 0.2, p_if_away: 0.05 })], 10);
  assert.deepEqual(lines.map((l) => [l.team_id, l.kind, l.win, l.lose]), [[20, "relegation", 0.05, 0.3], [10, "title", 0.4, 0.2]]);
  assert.ok(Math.abs(lines[0]!.swing - 0.25) < 1e-9);
});

test("bỏ dòng chênh quá nhỏ, nhánh quá ít lần mô phỏng, và loại suất lạ", () => {
  assert.equal(stakeLines([row({ p_if_home: 0.21 })], 10).length, 0);
  assert.equal(stakeLines([row({ n_away: 100 })], 10).length, 0);
  assert.equal(stakeLines([row({ kind: "cup" })], 10).length, 0);
  assert.equal(stakeLines([row({ n_draw: 50 })], 10)[0]!.draw, null, "nhánh hoà thiếu thì để trống, vẫn giữ dòng");
});

test("xếp trận theo chênh lệch lớn nhất", () => {
  const stakes = new Map([[1, [row({})]], [2, [row({ match_id: 2, p_if_home: 0.9, p_if_away: 0.1 })]], [3, [row({ match_id: 3, p_if_home: 0.2 })]]]);
  const ranked = rankByStakes([{ id: 1, home_team_id: 10 }, { id: 2, home_team_id: 10 }, { id: 3, home_team_id: 10 }, { id: 4, home_team_id: 10 }], stakes);
  assert.deepEqual(ranked.map((r) => r.match.id), [2, 1]);
});

test("vòng tới: chỉ các trận cùng vòng với trận sớm nhất", () => {
  const ms = [{ round: "18", kickoff_at: "2026-12-30T19:30:00Z" }, { round: "17", kickoff_at: "2026-12-26T15:00:00Z" }, { round: "17", kickoff_at: "2026-12-27T14:00:00Z" }];
  assert.deepEqual(nextRound(ms).map((m) => m.kickoff_at.slice(8, 10)), ["26", "27"]);
  assert.equal(nextRound([{ round: null, kickoff_at: "a" }, { round: "2", kickoff_at: "b" }]).length, 2);
  assert.deepEqual(nextRound([]), []);
});

test("chữ và phần trăm", () => {
  const [line] = stakeLines([row({ kind: "relegation", p_if_home: 0.004, p_if_away: 0.3 })], 10);
  assert.equal(stakesText("vi").sentence("Fulham", line!), "Khả năng Fulham xuống hạng là <1% nếu thắng và 30% nếu thua.");
  assert.equal(stakesText("en").sentence("Fulham", line!), "Fulham's chance of relegation is <1% with a win and 30% with a defeat.");
  assert.deepEqual([stakePercent(null), stakePercent(0.996), stakePercent(1), stakePercent(0)], ["–", ">99%", "100%", "0%"]);
});
