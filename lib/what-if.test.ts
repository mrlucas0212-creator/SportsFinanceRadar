import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match, Team } from "./football-view.ts";
import { nextRound, packPlayed, unpackPlayed, whatIf } from "./what-if.ts";

const team = (id: number): Team => ({ id, slug: `t${id}`, name: `T${id}`, short_name: `T${id}` });
const teams = [1, 2, 3, 4].map(team);
let next = 1;
const match = (home: number, away: number, over: Partial<Match> = {}): Match => ({
  id: next++, round: "1", kickoff_at: "2026-12-01T15:00:00Z", kickoff_confirmed: true, status: "finished",
  home_team_id: home, away_team_id: away, home_score: 1, away_score: 0, slug_vi: "", slug_en: "", ...over,
});
const NOW = Date.parse("2026-12-20T00:00:00Z");
const soon = (home: number, away: number, over: Partial<Match> = {}) =>
  match(home, away, { round: "2", status: "scheduled", home_score: null, away_score: null, kickoff_at: "2026-12-26T15:00:00Z", ...over });

test("vòng sắp tới: cùng vòng với trận gần nhất, bỏ trận hoãn, chưa chốt giờ và đã tới giờ", () => {
  const a = soon(1, 2);
  const b = soon(3, 4, { kickoff_at: "2026-12-27T15:00:00Z" });
  const all = [match(1, 2), a, b, soon(1, 3, { round: "3", kickoff_at: "2027-01-02T15:00:00Z" }), soon(2, 4, { status: "postponed" }),
    soon(2, 3, { kickoff_confirmed: false }), soon(4, 1, { kickoff_at: "2026-12-19T15:00:00Z" })];
  assert.deepEqual(nextRound(all, NOW).map((m) => m.id), [a.id, b.id]);
  assert.deepEqual(nextRound([match(1, 2)], NOW), []);
});

test("bảng giả định: cộng điểm theo lựa chọn, giữ hạng và điểm hiện tại để so", () => {
  // Hiện tại: T1 3 điểm, T3 3 điểm, T2 và T4 0 điểm.
  const a = soon(2, 1);
  const b = soon(4, 3);
  const all = [match(1, 2), match(3, 4), a, b];
  const same = whatIf(teams, all, null, {});
  assert.deepEqual(same.map((r) => [r.rank, r.was, r.points]), [[1, 1, 3], [1, 1, 3], [3, 3, 0], [3, 3, 0]]);
  const rows = whatIf(teams, all, null, { [a.id]: "home", [b.id]: "draw" });
  assert.deepEqual(rows.map((r) => [r.team_id, r.rank, r.was, r.points, r.was_points, r.played]),
    [[3, 1, 1, 4, 3, 2], [1, 2, 1, 3, 3, 2], [2, 2, 3, 3, 0, 2], [4, 4, 3, 1, 0, 2]]);
});

test("lựa chọn cho trận đã có kết quả thật thì bỏ qua", () => {
  const done = match(1, 2);
  assert.deepEqual(whatIf(teams, [done], null, { [done.id]: "away" }), whatIf(teams, [done], null, {}));
});

test("bản gọn các trận đã đá cho đúng bảng như bản đầy đủ, và bỏ trận không tính vào bảng", () => {
  const a = soon(2, 1);
  const played = [match(1, 2, { home_score: 2, away_score: 2 }), match(3, 4, { away_score: 3 }), match(4, 1, { home_score: 0 }), match(2, 3, { home_score: 4 })];
  const noise = [match(1, 3, { round: "Play-off" }), soon(3, 4, { status: "postponed" }), match(1, 4, { status: "live" })];
  const packed = packPlayed([...played, ...noise, a]);
  assert.equal(packed.length, 4);
  for (const order of [null, ["head_to_head_points", "head_to_head_goal_diff", "goal_diff", "away_goals"] as const]) {
    for (const guess of [{}, { [a.id]: "home" }] as const) {
      const rules = order && [...order];
      assert.deepEqual(whatIf(teams, [...unpackPlayed(packed), a], rules, guess), whatIf(teams, [...played, ...noise, a], rules, guess));
    }
  }
});
