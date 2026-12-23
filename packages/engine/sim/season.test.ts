import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeProbabilities, scoreModel, topScorelines } from "../core/poisson.ts";
import { parseLeagueRules, rankTeams, type PlayedMatch } from "../rules/league.ts";
import { simulateSeason, simulateSeasonStakes, type Fixture } from "./season.ts";

// Mọi đội và kết quả ở đây là giả định, chỉ để kiểm thuật toán.
const rules = (tiebreakers: string[], extra = {}) =>
  parseLeagueRules({ schema_version: 1, points: { win: 3, draw: 1, loss: 0 }, tiebreakers: ["points", ...tiebreakers], ...extra });
const m = (home_team_id: number, away_team_id: number, home_score: number, away_score: number): PlayedMatch => ({
  home_team_id, away_team_id, home_score, away_score,
});
const order = (groups: { team_id: number }[][]) => groups.map((g) => g.map((r) => r.team_id));
const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b} (±${eps})`);

test("đối đầu trước hay hiệu số trước cho thứ hạng khác nhau", () => {
  // Đội 1 và 2 cùng 3 điểm: 1 thắng 2, nhưng 2 có hiệu số tốt hơn.
  const ms = [m(1, 2, 1, 0), m(2, 3, 5, 0), m(3, 1, 1, 0)];
  assert.deepEqual(order(rankTeams([1, 2, 3], ms, rules(["goal_diff"]))), [[2], [1], [3]]);
  // Cả ba cùng 3 điểm đối đầu vòng tròn, nên phải xuống tiêu chí sau.
  assert.deepEqual(order(rankTeams([1, 2, 3], ms, rules(["head_to_head_points"]))), [[1, 2, 3]]);
  const two = [m(1, 2, 1, 0), m(2, 3, 5, 0), m(1, 3, 0, 1), m(3, 4, 0, 1)];
  const rank = order(rankTeams([1, 2, 3, 4], two, rules(["head_to_head_points", "goal_diff"])));
  assert.deepEqual(rank.flat().sort(), [1, 2, 3, 4]);
  // Mới đá một lượt: đối đầu chưa được tính, hai đội vẫn bằng nhau.
  const oneLeg = [m(1, 2, 1, 0), m(2, 3, 5, 0), m(4, 1, 1, 0), m(4, 3, 1, 0)];
  assert.deepEqual(order(rankTeams([1, 2, 3, 4], oneLeg, rules(["head_to_head_points"]))), [[4], [1, 2], [3]]);
  assert.deepEqual(order(rankTeams([1, 2, 3, 4], oneLeg, rules(["head_to_head_points", "goal_diff"]))), [[4], [2], [1], [3]]);
  // Đủ hai lượt giữa đội 1 và 2 (đội 1 thắng cả hai), cùng 6 điểm: đối đầu quyết định dù hiệu số đội 2 tốt hơn.
  const pair = [m(1, 2, 1, 0), m(2, 1, 0, 1), m(2, 3, 5, 0), m(3, 2, 0, 5), m(4, 1, 1, 0), m(4, 3, 1, 0), m(3, 4, 0, 1)];
  assert.deepEqual(order(rankTeams([1, 2, 3, 4], pair, rules(["head_to_head_points"]))), [[4], [1], [2], [3]]);
  assert.deepEqual(order(rankTeams([1, 2, 3, 4], pair, rules(["goal_diff"]))), [[4], [2], [1], [3]]);
});

test("điểm trừ được áp dụng", () => {
  const r = rules(["goal_diff"], { deductions: [{ team_id: 1, points: 4 }] });
  const table = rankTeams([1, 2], [m(1, 2, 2, 0)], r);
  assert.deepEqual(order(table), [[2], [1]]);
  assert.equal(table[1]![0]!.points, -1);
});

test("từ chối luật giải lạ hoặc thiếu", () => {
  assert.throws(() => rules(["may_rui"]));
  assert.throws(() => rules(["goal_diff", "goal_diff"]));
  assert.throws(() => rules([], { slots: [{ label_key: "x", from_rank: 3, to_rank: 1 }] }));
  assert.throws(() => parseLeagueRules({ schema_version: 1, points: { win: 3 }, tiebreakers: ["points"] }));
  assert.throws(() => rankTeams([1, 2], [m(1, 9, 0, 0)], rules([])));
});

test("xác suất trận: tổng bằng 1, đối xứng, khớp công thức Poisson", () => {
  const even = outcomeProbabilities(scoreModel(1.3, 1.3));
  near(even.p_home + even.p_draw + even.p_away, 1, 1e-12);
  near(even.p_home, even.p_away, 1e-12);
  const nil = topScorelines(scoreModel(0.5, 0.5), 1)[0]!;
  assert.deepEqual([nil.home, nil.away], [0, 0]);
  near(nil.p, Math.exp(-1), 1e-9);
  // rho âm làm tăng 0–0 và 1–1, tức là tăng xác suất hoà.
  assert.ok(outcomeProbabilities(scoreModel(1.3, 1.3, -0.1)).p_draw > even.p_draw);
  assert.throws(() => scoreModel(0, 1));
});

const fourTeams = [1, 2, 3, 4];
const roundRobin = (strong: number): Fixture[] =>
  fourTeams.flatMap((h) =>
    fourTeams.filter((a) => a !== h).map((a) => ({
      home_team_id: h, away_team_id: a, home_goals: h === strong ? 2.5 : 1.2, away_goals: a === strong ? 2.5 : 1.2,
    })));
const slots = { slots: [{ label_key: "champion", from_rank: 1, to_rank: 1 }, { label_key: "relegation", from_rank: 4, to_rank: 4 }] };

test("mô phỏng mùa: chạy lại cho kết quả y hệt, xác suất hợp lệ", () => {
  const input = { team_ids: fourTeams, played: [], fixtures: roundRobin(1), rules: rules(["goal_diff", "goals_for"], slots), rho: 0, seed: 7, iterations: 3000 };
  const a = simulateSeason(input);
  assert.deepEqual(a, simulateSeason(input));
  assert.notDeepEqual(a, simulateSeason({ ...input, seed: 8 }));
  for (const t of a) near(t.ranks.reduce((x, y) => x + y), 1, 1e-9);
  near(a.reduce((x, t) => x + t.slots.champion!, 0), 1, 1e-9);
  assert.ok(a[0]!.slots.champion! > 0.7);
});

test("mô phỏng khớp xác suất tính tay khi chỉ còn một trận quyết định", () => {
  // Hai đội, một trận còn lại, chưa ai có điểm: vô địch = thắng, hoà thì bốc thăm.
  const p = outcomeProbabilities(scoreModel(1.6, 1.1));
  const [home] = simulateSeason({
    team_ids: [1, 2], played: [], fixtures: [{ home_team_id: 1, away_team_id: 2, home_goals: 1.6, away_goals: 1.1 }],
    rules: rules(["goal_diff"], { slots: [{ label_key: "champion", from_rank: 1, to_rank: 1 }] }), rho: 0, seed: 1, iterations: 40_000,
  });
  near(home!.slots.champion!, p.p_home + p.p_draw / 2, 0.01);
});

test("đội đã chắc suất có xác suất đúng bằng 1", () => {
  const [first] = simulateSeason({
    team_ids: [1, 2], played: [m(1, 2, 3, 0), m(2, 1, 0, 3)], fixtures: [{ home_team_id: 1, away_team_id: 2, home_goals: 1, away_goals: 3 }],
    rules: rules(["goal_diff"]), rho: 0, seed: 1, iterations: 500,
  });
  assert.equal(first!.ranks[0], 1);
});

test("tính cả độ bất định thì bớt tự tin, và vẫn lặp lại được", () => {
  const base = { team_ids: fourTeams, played: [], fixtures: roundRobin(1), rules: rules(["goal_diff", "goals_for"], slots), rho: 0, seed: 7, iterations: 4000 };
  const uncertain = { ...base, uncertainty: { sd: { 1: 120, 2: 120, 3: 120, 4: 120 }, per_point: 0.002 } };
  const sure = simulateSeason(base)[0]!.slots.champion!;
  const unsure = simulateSeason(uncertain)[0]!.slots.champion!;
  assert.ok(unsure < sure - 0.02, `${unsure} phải nhỏ hơn ${sure}`);
  assert.deepEqual(simulateSeason(uncertain), simulateSeason(uncertain));
  const zero = simulateSeason({ ...base, uncertainty: { sd: { 1: 0, 2: 0, 3: 0, 4: 0 }, per_point: 0.002 } })[0]!.slots.champion!;
  near(zero, sure, 0.03);
  assert.throws(() => simulateSeason({ ...base, uncertainty: { sd: { 1: 50 }, per_point: 0.002 } }));
});

test("độ quan trọng của trận: đếm theo kết quả, không đổi dự báo cả mùa", () => {
  // Hai đội 1 và 2 bằng điểm, còn đúng một trận đối đầu: ai thắng người đó vô địch.
  const input = {
    team_ids: [1, 2, 3], rho: 0, seed: 7, iterations: 4000,
    rules: rules(["goal_diff"], { slots: [{ label_key: "title", from_rank: 1, to_rank: 1 }, { label_key: "relegation", from_rank: 3, to_rank: 3 }] }),
    played: [m(1, 3, 2, 0), m(2, 3, 2, 0), m(3, 1, 0, 1), m(3, 2, 0, 1), m(2, 1, 1, 1)],
    fixtures: [{ home_team_id: 1, away_team_id: 2, home_goals: 1.4, away_goals: 1.1 }] satisfies Fixture[],
  };
  const { forecast, stakes, rank_points } = simulateSeasonStakes(input, [0]);
  assert.deepEqual(forecast, simulateSeason(input), "theo dõi trận không làm đổi dự báo");
  const o = stakes[0]!.outcomes;
  assert.equal(o.home.n + o.draw.n + o.away.n, 4000);
  assert.equal(o.home.home.title, 1);
  assert.equal(o.home.away.title, 0);
  assert.equal(o.away.away.title, 1);
  near(o.draw.home.title! + o.draw.away.title!, 1, 1e-9); // hoà thì bốc thăm, nhưng luôn có đúng một nhà vô địch
  assert.equal(o.home.home.relegation, 0);
  // Xác suất chung phải bằng trung bình có trọng số của ba nhánh.
  const title1 = forecast.find((f) => f.team_id === 1)!.slots.title!;
  near(title1, (o.home.n * o.home.home.title! + o.draw.n * o.draw.home.title! + o.away.n * o.away.home.title!) / 4000, 1e-9);
  assert.throws(() => simulateSeasonStakes(input, [1]));
  // Số điểm theo thứ hạng: nhà vô địch có 10 điểm (thắng) hoặc 8 (hoà), đội cuối luôn 0.
  assert.deepEqual(rank_points.map((r) => r.rank), [1, 2, 3]);
  assert.deepEqual([rank_points[0]!.p90, rank_points[2]!.mean, rank_points[2]!.p90], [10, 0, 0]);
  assert.ok([8, 10].includes(rank_points[0]!.p10) && [7, 8].includes(rank_points[1]!.p50));
  near(rank_points[0]!.mean, 10 - 2 * (o.draw.n / 4000), 1e-9);
  near(rank_points.reduce((a, r) => a + r.mean, 0), forecast.reduce((a, f) => a + f.mean_points, 0), 1e-9);
});
