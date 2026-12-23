import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match, Team } from "./football-view.ts";
import { rankHistory, strengthPoints, venueStandings } from "./table-view.ts";

const teams: Team[] = [1, 2, 3].map((id) => ({ id, slug: `t${id}`, name: `Đội ${id}`, short_name: `D${id}` }));
let next = 0;
const m = (day: number, h: number, a: number, hs: number | null, as: number | null, status: Match["status"] = "finished"): Match => ({
  id: ++next, round: null, kickoff_at: `2026-08-${String(day).padStart(2, "0")}T12:00:00Z`, kickoff_confirmed: true, status,
  home_team_id: h, away_team_id: a, home_score: hs, away_score: as, slug_vi: "", slug_en: "",
});
const games = [m(1, 1, 2, 2, 0), m(2, 3, 1, 1, 1), m(3, 2, 3, 0, 1), m(4, 2, 1, 3, 0), m(5, 1, 3, 4, 0), m(6, 3, 2, null, null, "scheduled")];

test("bảng sân nhà và sân khách chỉ tính đúng một phía của mỗi trận", () => {
  const home = venueStandings(teams, games, "home");
  assert.deepEqual(home.map((r) => [r.team_id, r.rank, r.played, r.points, r.gf, r.ga]), [[1, 1, 2, 6, 6, 0], [2, 2, 2, 3, 3, 1], [3, 3, 1, 1, 1, 1]]);
  const away = venueStandings(teams, games, "away");
  assert.deepEqual(away.map((r) => [r.team_id, r.played, r.points]), [[3, 2, 3], [1, 2, 1], [2, 1, 0]]);
  // Tổng hai bảng bằng bảng chung.
  for (const t of teams) assert.equal(home.find((r) => r.team_id === t.id)!.played + away.find((r) => r.team_id === t.id)!.played, games.filter((g) => g.status === "finished" && [g.home_team_id, g.away_team_id].includes(t.id)).length);
});

test("bằng điểm, hiệu số và bàn thắng thì đồng hạng", () => {
  const rows = venueStandings(teams, [m(1, 1, 3, 1, 0), m(1, 2, 3, 1, 0)], "home");
  assert.deepEqual(rows.map((r) => r.rank), [1, 1, 3]);
});

test("hạng sau từng trận của một đội, tính cả trận của đội khác đã xong tới lúc đó", () => {
  const steps = rankHistory(teams, games, null, 1);
  assert.deepEqual(steps.map((s) => [s.n, s.rank, s.points, s.result, s.score, s.at_home]), [[1, 1, 3, "win", "2–0", true], [2, 1, 4, "draw", "1–1", false], [3, 2, 4, "loss", "0–3", false], [4, 1, 7, "win", "4–0", true]]);
  assert.deepEqual(rankHistory(teams, games, null, 3).map((s) => s.rank), [2, 2, 2]);
  assert.deepEqual(rankHistory(teams, [], null, 1), []);
});

test("sức công–thủ: cần đủ trận; có thứ hạng từng mặt", () => {
  assert.equal(strengthPoints(teams, games), null);
  const out = strengthPoints(teams, games, 2)!;
  const of = new Map(out.points.map((p) => [p.team_id, p]));
  assert.deepEqual([of.get(1)!.attack_rank, of.get(1)!.name, out.matches], [1, "Đội 1", 5]);
  assert.deepEqual(out.points.map((p) => p.defence_rank).sort(), [1, 2, 3]);
});
