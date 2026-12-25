import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match } from "./football-view.ts";
import { compareSides, recentMatches } from "./match-compare.ts";

// Đội và tỉ số là giả.
let n = 0;
const m = (home: number, away: number, hs: number, as: number): Match => ({ id: ++n, round: null, kickoff_at: `2026-09-${String(n).padStart(2, "0")}T12:00:00Z`, kickoff_confirmed: true, status: "finished", home_team_id: home, away_team_id: away, home_score: hs, away_score: as, slug_vi: `m${n}`, slug_en: `m${n}` });
// Đội 1: nhà 2–0, 1–0, 2–2; khách 0–3, 1–1, 0–1. Đội 2: khách 3–0, 2–2, 1–1; nhà 3–0, 0–1.
const prior = [m(1, 3, 2, 0), m(1, 4, 1, 0), m(2, 1, 3, 0), m(3, 1, 1, 1), m(3, 2, 0, 3), m(4, 2, 2, 2), m(2, 4, 0, 1), m(1, 2, 2, 2), m(4, 1, 1, 0)];

test("so sánh hai đội lấy từ bảng dữ kiện chung; dòng nào thiếu mẫu thì bỏ", () => {
  const rows = compareSides(prior, 1, 2);
  const get = (k: string) => { const r = rows.find((x) => x.key === k)!; return [r.home, r.away, r.kind, r.better]; };
  assert.deepEqual(rows.map((r) => r.key), ["ppg", "venue_ppg", "scored", "conceded", "clean", "blank"]);
  assert.deepEqual(get("ppg"), [1.33, 1.6, "rate", "high"]); // đội 1: 8 điểm/6 trận; đội 2: 8 điểm/5 trận
  assert.deepEqual(get("venue_ppg"), [2.33, 1.67, "rate", "high"]); // đội 1 ở sân nhà 7/3; đội 2 ở sân khách 5/3
  assert.deepEqual([get("scored"), get("conceded")], [[1, 2, "rate", "high"], [1.17, 1, "rate", "low"]]);
  assert.deepEqual([get("clean"), get("blank")], [[0.33, 0.4, "share", "high"], [0.33, 0.2, "share", "low"]]);
  // Chưa đủ ba trận thì không so; ba trận thì có điểm và bàn nhưng chưa có dòng sân và tỉ lệ sạch lưới.
  assert.deepEqual(compareSides(prior.slice(0, 3), 1, 2), []);
  assert.deepEqual(compareSides(prior, 4, 3).map((r) => r.key), ["ppg", "scored", "conceded"]);
});

test("trận gần nhất: mới nhất trước, tỉ số nhìn từ phía đội", () => {
  const r = recentMatches(prior, 1, 3);
  assert.deepEqual(r.map((x) => [x.opponent_id, x.at_home, x.goals_for, x.goals_against, x.result]), [[4, false, 0, 1, "loss"], [2, true, 2, 2, "draw"], [3, false, 1, 1, "draw"]]);
});
