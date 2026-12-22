import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeProbabilities, scoreModel, scoreSampler } from "../core/poisson.ts";
import { createRng } from "../core/rng.ts";
import { expectedGoals, promotedRatings, updateRatings, type IndexParams, type RatedMatch, type TeamRating } from "./lucas-index.ts";

// Tham số và kết quả ở đây là giả định để kiểm thuật toán, không phải tham số dùng thật.
const params: IndexParams = { mean: 1500, initial_sd: 350, min_sd: 30, drift_per_day: 0, home_advantage: 0 };
const T0 = "2026-01-01T00:00:00Z";
const day = (n: number) => new Date(Date.parse(T0) + n * 86_400_000).toISOString();
const team = (team_id: number, rating: number, sd: number): TeamRating => ({ team_id, rating, sd, as_of: T0 });
const match = (match_id: number, h: number, a: number, hs: number, as: number, extra = {}): RatedMatch => ({
  match_id, kickoff_at: day(match_id), home_team_id: h, away_team_id: a, home_score: hs, away_score: as, neutral: false, ...extra,
});
const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b} (±${eps})`);

test("khớp công thức Glicko tính tay cho một trận thắng 1 bàn", () => {
  // Đội 1500 (sd 200) thắng đội 1400 (sd 30): g = 0,9955; E = 0,639.
  const { changes } = updateRatings([team(1, 1500, 200), team(2, 1400, 30)], [match(1, 1, 2, 1, 0)], params);
  const q = Math.log(10) / 400;
  const g = 1 / Math.sqrt(1 + (3 * q * q * 900) / Math.PI ** 2);
  const e = 1 / (1 + 10 ** ((-g * 100) / 400));
  near(g, 0.9955, 1e-4);
  near(e, 0.639, 1e-3);
  const precision = 1 / 200 ** 2 + q * q * g * g * e * (1 - e);
  near(changes[0]!.sd, Math.sqrt(1 / precision), 1e-9);
  near(changes[0]!.delta, ((q * g) / precision) * (1 - e) * (2.2 / 2.3), 1e-9);
});

test("hướng thay đổi hợp lý", () => {
  const start = [team(1, 1500, 80), team(2, 1500, 80)];
  const delta = (hs: number, as: number, p = params, extra = {}) => updateRatings(start, [match(1, 1, 2, hs, as, extra)], p).changes[0]!.delta;
  near(delta(1, 1), 0, 1e-9);
  assert.ok(delta(3, 0) > delta(1, 0) && delta(1, 0) > 0);
  near(delta(1, 0), -delta(0, 1), 1e-9);
  const homeBonus = { ...params, home_advantage: 60 };
  assert.ok(delta(1, 1, homeBonus) < 0, "hoà trên sân nhà là dưới kỳ vọng");
  near(delta(1, 1, homeBonus, { neutral: true }), 0, 1e-9);
});

test("độ bất định giảm khi đá, tăng khi nghỉ, không vượt trần", () => {
  const drift = { ...params, drift_per_day: 5 };
  const start = [team(1, 1500, 100), team(2, 1500, 100)];
  const sdAfter = (n: number) => updateRatings(start, [{ ...match(1, 1, 2, 1, 0), kickoff_at: day(n) }], drift).changes[0]!.sd;
  assert.ok(sdAfter(0) < 100);
  assert.ok(sdAfter(300) > sdAfter(0));
  assert.ok(sdAfter(100_000) <= params.initial_sd);
});

test("tìm lại đúng thứ tự sức mạnh từ kết quả giả lập", () => {
  const truth = [1650, 1575, 1500, 1425, 1350];
  const goals = { base_home: 1.35, base_away: 1.35, per_point: 0.0022 };
  const random = createRng(11);
  const matches: RatedMatch[] = [];
  for (let round = 0; round < 30; round++) truth.forEach((h, i) => truth.forEach((a, j) => {
    if (i === j) return;
    const e = expectedGoals(h, a, false, goals);
    const [hs, as] = scoreSampler(scoreModel(e.home_goals, e.away_goals))(random);
    matches.push(match(matches.length + 1, i + 1, j + 1, hs, as));
  }));
  const { ratings } = updateRatings([], matches, params);
  const order = [...ratings].sort((a, b) => b.rating - a.rating).map((r) => r.team_id);
  assert.deepEqual(order, [1, 2, 3, 4, 5]);
  // Xáo thứ tự đầu vào không đổi kết quả, vì engine tự xếp theo giờ bóng lăn.
  const again = updateRatings([], [...matches].reverse(), params).ratings;
  assert.deepEqual(new Map(again.map((r) => [r.team_id, r.rating])), new Map(ratings.map((r) => [r.team_id, r.rating])));
});

test("đội mới lên hạng bắt đầu dưới trung bình với độ bất định lớn", () => {
  const [p] = promotedRatings([9], [team(1, 1380, 50), team(2, 1420, 60)], T0, params);
  assert.deepEqual(p, { team_id: 9, rating: 1400, sd: 350, as_of: T0 });
  assert.throws(() => promotedRatings([9], [], T0, params));
});

test("từ chối đầu vào sai", () => {
  assert.throws(() => updateRatings([], [match(1, 1, 1, 0, 0)], params));
  assert.throws(() => updateRatings([], [match(1, 1, 2, 0, 0), match(1, 2, 1, 0, 0)], params));
  assert.throws(() => updateRatings([{ ...team(1, 1500, 50), as_of: day(9) }], [match(1, 1, 2, 0, 0)], params));
  assert.throws(() => updateRatings([], [], { ...params, min_sd: 0 }));
});

test("đổi Index thành bàn thắng kỳ vọng", () => {
  const p = { base_home: 1.5, base_away: 1.2, per_point: 0.002 };
  assert.deepEqual(expectedGoals(1500, 1500, false, p), { home_goals: 1.5, away_goals: 1.2 });
  const n = expectedGoals(1500, 1500, true, p);
  near(n.home_goals, n.away_goals, 1e-12);
  const s = expectedGoals(1700, 1500, true, p);
  const o = outcomeProbabilities(scoreModel(s.home_goals, s.away_goals));
  assert.ok(o.p_home > o.p_away);
});
