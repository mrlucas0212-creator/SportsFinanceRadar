import assert from "node:assert/strict";
import { test } from "node:test";
import { chance, isLeaguePhase, matchdays, parseLeaguePhase, playoffGroups, zoneOf } from "./cup-view.ts";
import type { Match, Standing } from "./football-view.ts";

const phase = { teams: 36, matches_each: 8, direct_to_rank: 8, playoff_to_rank: 24 };
const m = (id: number, round: string | null, status: Match["status"] = "finished"): Match => ({ id, round, kickoff_at: "2026-09-15T19:00:00Z", kickoff_confirmed: true, status,
  home_team_id: 1, away_team_id: 2, home_score: 1, away_score: 0, slug_vi: "a", slug_en: "a" });

test("vòng phân hạng: đọc điều lệ, từ chối điều lệ thiếu hoặc vô lý; ba vùng theo hạng", () => {
  assert.deepEqual(parseLeaguePhase({ league_phase: phase }), phase);
  assert.deepEqual([parseLeaguePhase(null), parseLeaguePhase({}), parseLeaguePhase({ league_phase: { ...phase, playoff_to_rank: 8 } }), parseLeaguePhase({ league_phase: { ...phase, teams: "36" } })], [null, null, null, null]);
  assert.deepEqual([1, 8, 9, 24, 25, 36].map((r) => zoneOf(r, phase)), ["direct", "direct", "playoff", "playoff", "out", "out"]);
});

test("lượt trận: chỉ trận vòng phân hạng, xếp theo số lượt chứ không theo chữ; đếm trận đã xong", () => {
  const days = matchdays([m(1, "10"), m(2, "2"), m(3, "2", "scheduled"), m(4, "last-16"), m(5, null)]);
  assert.deepEqual(days.map((d) => [d.round, d.matches.length, d.finished]), [["2", 2, 1], ["10", 1, 1]]);
  assert.deepEqual([isLeaguePhase(m(1, "last-16")), isLeaguePhase(m(1, "7"))], [false, true]);
});

test("nhóm play-off theo điều 19.02: 9–10 gặp 23–24 … 15–16 gặp 17–18; thể thức khác thì không suy ra", () => {
  const table = Array.from({ length: 36 }, (_, i) => ({ team_id: i + 1, rank: i + 1 }) as Standing);
  const ids = playoffGroups(table, phase).map((g) => [g.seeded.map((r) => r.team_id), g.unseeded.map((r) => r.team_id)]);
  assert.deepEqual(ids, [[[9, 10], [23, 24]], [[11, 12], [21, 22]], [[13, 14], [19, 20]], [[15, 16], [17, 18]]]);
  assert.deepEqual(playoffGroups(table, { ...phase, direct_to_rank: 4 }), []);
});

test("phần trăm cơ hội: không làm tròn thành chắc chắn khi chưa chắc chắn", () => {
  assert.deepEqual([0, 0.004, 0.01, 0.456, 0.99, 0.996, 1].map(chance), ["0%", "<1%", "1%", "46%", "99%", ">99%", "100%"]);
});
