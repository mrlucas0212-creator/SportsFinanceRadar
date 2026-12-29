import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match } from "./football-view.ts";
import { luckLine, recentLoad, scheduleLines, shortRestRecord } from "./match-context.ts";

let id = 0;
const game = (day: string, home: number, away: number, hs: number | null, as: number | null) =>
  ({ id: ++id, kickoff_at: `${day}T15:00:00Z`, home_team_id: home, away_team_id: away, home_score: hs, away_score: as, status: hs === null ? "scheduled" : "finished" }) as unknown as Match;
// Đội 1: 1/12 thắng, 4/12 (nghỉ 3) hoà, 7/12 (nghỉ 3) thua, 20/12 (nghỉ 13) thắng, 23/12 (nghỉ 3) thắng.
const prior = [game("2026-12-01", 1, 2, 2, 0), game("2026-12-04", 3, 1, 1, 1), game("2026-12-07", 1, 4, 0, 1), game("2026-12-20", 5, 1, 0, 3), game("2026-12-23", 1, 6, 1, 0), game("2026-12-22", 7, 8, 1, 1)];

test("mật độ: đếm trận của đội trong 14 ngày trước giờ bóng lăn, không tính trận của đội khác", () => {
  assert.equal(recentLoad(prior, 1, "2026-12-26T15:00:00Z"), 2);
  assert.equal(recentLoad(prior, 1, "2026-12-08T15:00:00Z"), 3);
  assert.equal(recentLoad(prior, 9, "2026-12-26T15:00:00Z"), 0);
});

test("thành tích khi nghỉ ngắn: chỉ các trận cách trận trước không quá 4 ngày", () => {
  assert.deepEqual(shortRestRecord(prior, 1), { played: 3, won: 1, drawn: 1, lost: 1 });
  assert.deepEqual(shortRestRecord(prior, 7), { played: 0, won: 0, drawn: 0, lost: 0 });
});

test("câu lịch đấu: im lặng khi không có gì đáng nói, nói thành tích khi đủ 3 trận nghỉ ngắn", () => {
  const record = shortRestRecord(prior, 1);
  assert.deepEqual(scheduleLines("vi", "Arsenal", { rest: 7, load: 1, record }), []);
  assert.deepEqual(scheduleLines("vi", "Arsenal", { rest: 3, load: 2, record }), ["Arsenal đá trận này chỉ 3 ngày sau trận trước ở giải. Mùa này, khi nghỉ không quá 4 ngày giữa hai trận ở giải, đội thắng 1, hoà 1, thua 1."]);
  assert.equal(scheduleLines("en", "Arsenal", { rest: 2, load: 3, record: { played: 1, won: 1, drawn: 0, lost: 0 } }).length, 2);
});

test("điểm thật so với kỳ vọng: cần 8 trận, chênh dưới 2 điểm là đúng kỳ vọng", () => {
  assert.equal(luckLine("vi", "Arsenal", { played: 7, points: 20, expected: 12, diff: 8 }), null);
  assert.equal(luckLine("vi", "Arsenal", { played: 17, points: 40, expected: 36.84, diff: 3.16 }), "Arsenal có 40 điểm sau 17 trận, Radar AI kỳ vọng 36,8: hơn 3,2 điểm.");
  assert.match(luckLine("en", "Fulham", { played: 17, points: 18, expected: 23.5, diff: -5.5 })!, /5\.5 fewer\.$/);
  assert.match(luckLine("vi", "Fulham", { played: 17, points: 22, expected: 23.5, diff: -1.5 })!, /gần đúng kỳ vọng/);
});
