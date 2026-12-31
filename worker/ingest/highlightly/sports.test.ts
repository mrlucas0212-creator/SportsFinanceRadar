import assert from "node:assert/strict";
import { test } from "node:test";
import { createSports, mapGame, mapTable, statusOf, tableFrom } from "./sports.ts";

const base = { id: 7, date: "2026-12-27T23:00:00.000Z", homeTeam: { id: 1, name: "Kings", displayName: "Sacramento Kings", abbreviation: "SAC" }, awayTeam: { id: 2, name: "Jazz" } };
const game = (state: unknown, more = {}) => mapGame({ ...base, state, ...more });

test("trạng thái", () => {
  assert.deepEqual(["Not started", "Third quarter", "Finished after over time", "Final", "Postponed", "Cancelled", "Half time", "To be announced"].map(statusOf), ["scheduled", "live", "finished", "finished", "postponed", "cancelled", "live", "scheduled"]);
});

test("mỗi môn một dạng tỉ số, ra cùng một dạng, chủ nhà luôn trước", () => {
  const nba = game({ description: "Finished", score: { homeTeam: [26, 34, 33, 24, 10], awayTeam: [39, 36, 22, 20, 5] } })!;
  assert.deepEqual([nba.hs, nba.as, nba.periods.length, nba.note, nba.home.name], [127, 122, 5, { ot: true }, "Sacramento Kings"]);
  const volley = game({ description: "Finished", score: { current: "3 - 0", firstSet: "25 - 21", secondSet: "25 - 18", thirdSet: "25 - 14", fourthSet: null } })!;
  assert.deepEqual([volley.hs, volley.periods], [3, [[25, 21], [25, 18], [25, 14]]]);
  const mlb = game({ description: "Finished", score: { current: "3 - 4", home: { innings: [0, 1, 2] }, away: { innings: [0, 1, 3] } } })!;
  assert.deepEqual([mlb.hs, mlb.as, mlb.periods], [3, 4, [[0, 0], [1, 1], [2, 3]]]);
  assert.deepEqual(game({ description: "Finished", score: "31 - 6" })!.hs, 31);
  const pen = game({ description: "Finished after penalties", score: { current: "1 - 1", penalties: "4 - 2" } })!;
  assert.deepEqual(pen.note, { pen: [4, 2] });
  const cricket = game({ description: "Finished", winningTeamId: "2", teams: { home: { score: "110/5", info: null }, away: { score: "111/4", info: "8.4/10 ov, T:111" } } }, { startTime: "2026-12-27T14:30:00.000Z", format: "T10" })!;
  assert.deepEqual([cricket.hs, cricket.as, cricket.note, cricket.at], [110, 111, { cr: ["110/5", "111/4"], ov: [null, "8.4/10"], win: "away", fmt: "T10" }, "2026-12-27T14:30:00.000Z"]);
});

test("hiệp phụ và luân lưu nguồn tính vào tỉ số cuối: thêm một cột cho đủ, môn khác giữ nguyên", () => {
  const nhl = game({ description: "Finished", score: { current: "5 - 4", firstPeriod: "0 - 0", secondPeriod: "4 - 0", thirdPeriod: "0 - 4", overtimePeriod: "0 - 0" } })!;
  assert.deepEqual([nhl.periods.at(-1), nhl.note], [[1, 0], { ot: true, so: true }]);
  const extra = game({ description: "Finished after extra time", score: { current: "32 - 37", firstHalf: "11 - 15", secondHalf: "17 - 13" } })!;
  assert.deepEqual([extra.periods.at(-1), extra.note], [[4, 9], { ot: true }]);
  const seven = game({ description: "Finished after penalties", score: { current: "34 - 29", firstHalf: "17 - 15", secondHalf: "13 - 12" } })!;
  assert.deepEqual([seven.periods.at(-1), seven.note], [[4, 2], { so: true }]);
  const football = game({ description: "Finished after penalties", score: { current: "1 - 1", penalties: "4 - 2", firstHalf: "0 - 1", secondHalf: "1 - 0" } })!;
  assert.deepEqual([football.periods.length, football.note], [2, { pen: [4, 2] }]);
  // Thiếu một hiệp mà không có dấu hiệu đá thêm: lỗi của nguồn, không đoán.
  assert.equal(game({ description: "Finished", score: { current: "3 - 1", firstPeriod: "1 - 0", secondPeriod: "1 - 1" } })!.periods.length, 2);
});

test("không bịa: thiếu tỉ số, thiếu đội, trước mùa thì bỏ; chưa đá thì không có tỉ số", () => {
  assert.equal(game({ description: "Finished", score: { current: null } }), null);
  assert.equal(game({ description: "Final", score: "1 - 0" }, { round: "preseason" }), null);
  assert.equal(game({ description: "Not started" }, { homeTeam: { id: null, name: "TBD" } }), null);
  assert.deepEqual([game({ description: "Not started", score: { current: "0 - 0" } })!.hs], [null]);
});

test("bảng xếp hạng của nguồn và bảng tự tính", () => {
  const t = mapTable({ groups: [{ name: "Bundesliga 26/27", standings: [{ team: { id: 9 }, wins: 17, draws: 0, loses: 1, points: 34, position: 1, gamesPlayed: 18, scoredGoals: 606, receivedGoals: 510 }] }] })!;
  assert.deepEqual(t, [{ name: "Bundesliga", rows: [{ key: "9", pos: 1, p: 18, w: 17, d: 0, l: 1, f: 606, a: 510, pts: 34 }] }]);
  const own = tableFrom([game({ description: "Final", score: "10 - 7" })!, game({ description: "Not started" })!])!;
  assert.deepEqual(own[0]!.rows.map((r) => [r.key, r.pos, r.w, r.l, r.d]), [["1", 1, 1, 0, null], ["2", 2, 0, 1, null]]);
  assert.equal(mapTable({ data: [] }), null);
  const play = (home: string, away: string, round: string) => game({ description: "Final", score: "3 - 1" }, { round, homeTeam: { id: home, name: home }, awayTeam: { id: away, name: away } })!;
  assert.deepEqual(tableFrom([play("A", "B", "regular-season"), play("A", "B", "post-season"), play("American All-Stars", "National All-Stars", "regular-season")])![0]!.rows.map((r) => [r.key, r.p]), [["A", 1], ["B", 1]]);
  assert.equal(tableFrom(Array.from({ length: 30 }, (_, i) => play(`h${i}`, `a${i}`, "regular-season"))), null);
});

test("dừng đúng ngân sách, máy chủ rớt thì hỏi lại", async () => {
  let n = 0;
  const api = createSports({ api_key: "x", acquire: async () => {}, budget: 2, fetch: (async () => { n++; return Response.json({ data: [], pagination: { totalCount: 0 } }); }) as typeof fetch });
  await api.games("nba", "league=NBA", 2027); await api.games("nba", "league=NBA", 2027);
  await assert.rejects(api.games("nba", "league=NBA", 2027), /Hết 2 lượt/);
  assert.equal(n, 2);
});
