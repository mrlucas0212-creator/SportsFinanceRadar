import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match } from "./football-view.ts";
import { compareSides, recentMatches } from "./match-compare.ts";

// Đội và tỉ số là giả.
let n = 0;
const m = (home: number, away: number, hs: number, as: number): Match => ({ id: ++n, round: null, kickoff_at: `2026-09-${String(n).padStart(2, "0")}T12:00:00Z`, kickoff_confirmed: true, status: "finished", home_team_id: home, away_team_id: away, home_score: hs, away_score: as, slug_vi: `m${n}`, slug_en: `m${n}` });
// Đội 1: sân nhà thắng 2–0, 1–0; sân khách thua 0–3, hoà 1–1. Đội 2: sân khách thắng 3–0... 
const prior = [m(1, 3, 2, 0), m(1, 4, 1, 0), m(2, 1, 3, 0), m(3, 1, 1, 1), m(3, 2, 0, 3), m(4, 2, 2, 2), m(2, 4, 0, 1)];

test("so sánh hai đội: điểm, bàn, sạch lưới, tịt ngòi; dòng sân chỉ tính đúng sân của trận này", () => {
  const rows = compareSides(prior, 1, 2);
  const get = (k: string) => { const r = rows.find((x) => x.key === k)!; return [r.home, r.away, r.better]; };
  assert.deepEqual(rows.map((r) => r.key), ["ppg", "venue_ppg", "scored", "conceded", "clean", "blank"]);
  assert.deepEqual(get("ppg"), [7 / 4, 7 / 4, "high"]);
  assert.deepEqual(get("venue_ppg"), [3, 2, "high"]); // đội 1 ở sân nhà: 6 điểm/2 trận; đội 2 ở sân khách: 4 điểm/2 trận
  assert.deepEqual([get("scored"), get("conceded")], [[1, 2, "high"], [1, 0.75, "low"]]);
  assert.deepEqual([get("clean"), get("blank")], [[0.5, 0.5, "high"], [0.25, 0.25, "low"]]);
  // Chưa đủ ba trận thì không so; thiếu trận ở sân tương ứng thì bỏ dòng sân.
  assert.deepEqual(compareSides(prior.slice(0, 3), 1, 2), []);
  assert.ok(!compareSides(prior, 4, 3).some((r) => r.key === "venue_ppg"));
});

test("trận gần nhất: mới nhất trước, tỉ số nhìn từ phía đội", () => {
  const r = recentMatches(prior, 1, 3);
  assert.deepEqual(r.map((x) => [x.opponent_id, x.at_home, x.goals_for, x.goals_against, x.result]), [[3, false, 1, 1, "draw"], [2, false, 0, 3, "loss"], [4, true, 1, 0, "win"]]);
});
