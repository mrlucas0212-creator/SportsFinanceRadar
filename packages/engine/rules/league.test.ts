import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLeagueRules, rankTeams, type LeagueRules, type PlayedMatch } from "./league.ts";

const rules = (tiebreakers: LeagueRules["tiebreakers"]): LeagueRules => ({ points: { win: 3, draw: 1, loss: 0 }, tiebreakers, deductions: [], slots: [] });
const m = (home_team_id: number, away_team_id: number, home_score: number, away_score: number): PlayedMatch => ({ home_team_id, away_team_id, home_score, away_score });
const order = (matches: PlayedMatch[], r: LeagueRules) => rankTeams([1, 2, 3], matches, r).map((g) => g.map((t) => t.team_id));

test("bàn sân khách khi đối đầu: hai đội bằng điểm, hiệu số, bàn thắng và điểm đối đầu thì đội ghi nhiều bàn trên sân đối thủ đứng trên", () => {
  // Đội 1 và 2: hoà nhau cả hai lượt (2–2, 1–1), tổng 3–3; đội 2 ghi 2 bàn trên sân đội 1, đội 1 ghi 1 bàn trên sân đội 2.
  // Cả hai thắng đội 3 hai lần với cùng tỉ số nên bằng nhau ở mọi tiêu chí trước đó.
  const matches = [m(1, 2, 2, 2), m(2, 1, 1, 1), m(1, 3, 1, 0), m(3, 1, 0, 1), m(2, 3, 1, 0), m(3, 2, 0, 1)];
  assert.deepEqual(order(matches, rules(["goal_diff", "goals_for", "head_to_head_points"])), [[1, 2], [3]]);
  assert.deepEqual(order(matches, rules(["goal_diff", "goals_for", "head_to_head_points", "head_to_head_away_goals"])), [[2], [1], [3]]);
});

test("bàn sân khách khi đối đầu chỉ xét khi đã đá đủ hai lượt; tổng bàn sân khách thì xét được giữa mùa", () => {
  const matches = [m(1, 2, 2, 2), m(1, 3, 1, 0), m(3, 2, 0, 1)];
  assert.deepEqual(order(matches, rules(["goal_diff", "head_to_head_away_goals"])), [[1, 2], [3]]);
  // Tổng bàn sân khách: đội 2 ghi 3 (2 ở sân đội 1, 1 ở sân đội 3), đội 1 chưa đá sân khách.
  assert.deepEqual(order(matches, rules(["goal_diff", "head_to_head_away_goals", "away_goals"])), [[2], [1], [3]]);
});

test("điều lệ: nhận hai tiêu chí bàn sân khách, vẫn từ chối tiêu chí lạ", () => {
  const json = { schema_version: 1, points: { win: 3, draw: 1, loss: 0 }, deductions: [], slots: [], tiebreakers: ["points", "goal_diff", "head_to_head_away_goals", "away_goals"] };
  assert.deepEqual(parseLeagueRules(json).tiebreakers, ["goal_diff", "head_to_head_away_goals", "away_goals"]);
  assert.throws(() => parseLeagueRules({ ...json, tiebreakers: ["points", "fair_play"] }));
});

test("vòng phân hạng một bảng chung: thắng sân khách rồi thành tích gộp của đối thủ tách hai đội bằng nhau", () => {
  // Bốn đội, mỗi đội đá hai trận với hai đối thủ khác nhau. Đội 1 và 2 cùng 4 điểm, hiệu số +1, 2 bàn, 1 trận thắng.
  const teams = [1, 2, 3, 4];
  const ms = [m(3, 1, 0, 1), m(1, 4, 1, 1), m(2, 4, 1, 0), m(3, 2, 1, 1)];
  const rank = (t: LeagueRules["tiebreakers"]) => rankTeams(teams, ms, rules(t)).map((g) => g.map((x) => x.team_id));
  assert.deepEqual(rank(["goal_diff", "goals_for", "wins"])[0], [1, 2]);
  // Đội 1 thắng trên sân khách, đội 2 thắng trên sân nhà.
  assert.deepEqual(rank(["goal_diff", "goals_for", "wins", "away_wins"]).slice(0, 2), [[1], [2]]);
  // Bỏ tiêu chí sân khách: đối thủ của cả hai đều là đội 3 và 4 nên tổng điểm đối thủ bằng nhau, vẫn cùng hạng.
  assert.deepEqual(rank(["goal_diff", "goals_for", "wins", "opponent_points", "opponent_goal_diff", "opponent_goals_for"])[0], [1, 2]);
});

test("tổng điểm của đối thủ: đội gặp đối thủ mạnh hơn đứng trên", () => {
  // Đội 1 và 2 cùng thắng 1–0 một trận sân nhà; đối thủ của đội 1 (đội 3) có thêm một trận thắng, đối thủ của đội 2 (đội 4) thì không.
  const ms = [m(1, 3, 1, 0), m(2, 4, 1, 0), m(3, 5, 2, 0)];
  const out = rankTeams([1, 2, 3, 4, 5], ms, rules(["goal_diff", "goals_for", "away_goals", "wins", "away_wins", "opponent_points"])).map((g) => g.map((x) => x.team_id));
  assert.deepEqual(out.slice(0, 3), [[3], [1], [2]]);
});
