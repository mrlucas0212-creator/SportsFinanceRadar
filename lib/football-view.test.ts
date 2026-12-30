import assert from "node:assert/strict";
import { test } from "node:test";
import { formOf, isAwaiting, resultFor, schedule, standings, type Match, type Team } from "./football-view.ts";

// Đội và tỉ số giả.
const teams: Team[] = [1, 2, 3].map((id) => ({ id, slug: `d${id}`, name: `Đội ${id}`, short_name: `D${id}` }));
let id = 0;
const game = (home: number, away: number, day: number, score?: [number, number], status: Match["status"] = score ? "finished" : "scheduled"): Match => ({
  id: ++id, round: "1", kickoff_at: `2027-01-${String(day).padStart(2, "0")}T15:00:00Z`, kickoff_confirmed: true, status, home_team_id: home, away_team_id: away,
  home_score: score?.[0] ?? null, away_score: score?.[1] ?? null, slug_vi: "a-b", slug_en: "a-vs-b",
});

test("bảng xếp hạng: hiệu số tách đội bằng điểm, bằng hoàn toàn thì cùng hạng", () => {
  const table = standings(teams, [game(1, 2, 1, [3, 0]), game(2, 3, 2, [1, 0]), game(3, 1, 3, [1, 0])]);
  assert.deepEqual(table.map((r) => [r.team_id, r.rank, r.points]), [[1, 1, 3], [3, 2, 3], [2, 3, 3]]);
  assert.deepEqual(standings(teams, []).map((r) => r.rank), [1, 1, 1]);
});

test("trận đang đá không tính vào bảng", () => {
  const table = standings(teams, [game(1, 2, 1, [1, 0], "live")]);
  assert.ok(table.every((r) => r.points === 0));
});

test("phong độ: năm trận gần nhất, nhìn từ phía đội đó", () => {
  const ms = [game(1, 2, 6, [0, 0]), game(1, 2, 1, [1, 0]), game(2, 1, 2, [3, 0]), game(1, 3, 3, [1, 0]), game(3, 1, 4, [0, 2]), game(1, 2, 5, [0, 1])];
  assert.deepEqual(formOf(1, ms), ["loss", "win", "win", "loss", "draw"]);
  assert.equal(resultFor(2, ms[2]!), "win");
  assert.equal(resultFor(1, game(1, 2, 9)), null);
});

test("qua giờ bóng lăn mà chưa có tỉ số thì là đang chờ kết quả", () => {
  const m = game(1, 2, 9);
  const at = Date.parse(m.kickoff_at);
  assert.deepEqual([isAwaiting(m, at - 1), isAwaiting(m, at), isAwaiting(game(1, 2, 9, [1, 0]), at)], [false, true, false]);
});

test("lịch: sắp tới gần nhất trước, kết quả mới nhất trước, trận hoãn không nằm ở sắp tới", () => {
  const ms = [game(1, 2, 9), game(1, 3, 8), game(2, 3, 1, [0, 0]), game(1, 2, 2, [1, 1]), game(1, 2, 7, undefined, "postponed")];
  const { upcoming, results } = schedule(ms, 1);
  assert.deepEqual(upcoming.map((m) => m.kickoff_at.slice(8, 10)), ["08", "09"]);
  assert.deepEqual(results.map((m) => m.kickoff_at.slice(8, 10)), ["02"]);
  assert.equal(schedule(ms).results.length, 2);
});

test("buildRace: gom theo đội, mỗi ngày một mốc, màu theo tên đội", async () => {
  const { buildRace, SERIES_COLORS } = await import("./football-view.ts");
  const names = new Map([[1, "Zebra"], [2, "Alpha"]]);
  const p = (team_id: number, as_of: string, probability: number, backfilled = false) => ({ team_id, as_of, probability, backfilled });
  assert.equal(buildRace([p(1, "2026-09-01T00:00:00Z", 0.2)], names), null, "một mốc thì chưa vẽ");
  const race = buildRace([
    p(1, "2026-09-01T00:00:00Z", 0.2, true), p(2, "2026-09-01T00:00:00Z", 0.1, true),
    p(1, "2026-09-08T03:00:00Z", 0.3), p(1, "2026-09-08T09:00:00Z", 0.4), p(2, "2026-09-08T09:00:00Z", 0.05),
  ], names)!;
  assert.deepEqual(race.times, ["2026-09-01T00:00:00Z", "2026-09-08T09:00:00Z"]);
  assert.deepEqual(race.series.map((s) => [s.name, s.color, s.values]), [["Alpha", SERIES_COLORS[0], [0.1, 0.05]], ["Zebra", SERIES_COLORS[1], [0.2, 0.4]]]);
  assert.equal(race.backfilled_until, "2026-09-01T00:00:00Z");
});

test("tuổi đội hình: trung bình, trẻ nhất, lớn tuổi nhất; quá ít người thì không tóm tắt", async () => {
  const { squadAges } = await import("./football-view.ts");
  const a = squadAges([{ name: "A", age: 30 }, { name: "B", age: 19 }, { name: "C", age: 26 }, { name: "D", age: 19 }])!;
  assert.deepEqual([a.count, a.mean, a.youngest.name, a.oldest.name], [4, 23.5, "B", "A"]);
  assert.equal(squadAges([{ name: "A", age: 30 }]), null);
});

test("bảng xếp hạng: trừ điểm đội bị phạt và bỏ qua trận play-off", () => {
  const ms = [game(1, 2, 1, [3, 0]), game(2, 3, 2, [1, 0]), game(3, 1, 3, [0, 0])];
  const fined = teams.map((t) => (t.id === 1 ? { ...t, deducted: 2 } : t));
  assert.deepEqual(standings(teams, ms).map((r) => [r.team_id, r.points]), [[1, 4], [2, 3], [3, 1]]);
  assert.deepEqual(standings(fined, ms).map((r) => [r.team_id, r.points]), [[2, 3], [1, 2], [3, 1]]);
  assert.deepEqual(standings(teams, [...ms, { ...game(3, 1, 9, [5, 0]), round: "playoffs" }]).map((r) => [r.team_id, r.played, r.points]), [[1, 2, 4], [2, 2, 3], [3, 2, 1]]);
});

test("đổi bản chính: mỗi trận chỉ giữ dòng của bản mới nhất, kể cả khi hai dòng nằm ở hai trang đọc", async () => {
  const { newestVersionOnly } = await import("./football-view.ts");
  const rows = [{ match_id: 1, v: 5 }, { match_id: 1, v: 3 }, { match_id: "2", v: 5 }, { match_id: 3, v: 3 }, { match_id: 2, v: 3 }];
  assert.deepEqual(newestVersionOnly(rows).map((r) => `${r.match_id}:${r.v}`), ["1:5", "2:5", "3:3"]);
});
