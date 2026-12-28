import assert from "node:assert/strict";
import { test } from "node:test";
import { ttlOf } from "./edge-cache.ts";
import { clockText, DETAIL_TTL, detailPath, detailWindow, matchBoard, nameOf, parseDetail, pitchSpots, shirtName, type DetailEvent, type Lineup, type MatchDetail } from "./match-detail.ts";

// Trận, cầu thủ và con số là giả.
const event = (m: number, t: DetailEvent["t"], s: DetailEvent["s"], over: Partial<DetailEvent> = {}): DetailEvent => ({ m, x: 0, t, s, p: "A. Một", q: null, pi: 1, qi: null, ...over });
const detail = (events: DetailEvent[], over: Partial<MatchDetail> = {}): MatchDetail => ({ events, shots: null, stats: null, lineups: null, clock: null, at: null, ...over });
const goals = (b: ReturnType<typeof matchBoard>) => b.events.filter((e) => ["goal", "penalty", "own"].includes(e.t)).map((e) => [e.m, e.s, e.score.join("-")]);

test("đọc dữ liệu: phần sai dạng bị bỏ riêng, không còn gì thì null", () => {
  assert.equal(parseDetail(null), null);
  assert.equal(parseDetail({ events: [], stats: {}, shots: [], lineups: null }), null);
  const d = parseDetail({ events: [event(9, "yellow", "home"), { m: "9", t: "goal" }, null, event(3, "la" as "goal", "home")], stats: { on: [1, 7], xg: [1], fouls: ["a", 2] }, shots: [{ m: 4, x: 0, s: "away", o: "saved", z: [5, 5], p: "B" }], lineups: { home: { rows: [] }, away: {} }, clock: 63, at: "hôm qua" })!;
  assert.deepEqual([d.events.length, d.stats, d.shots![0]!.z, d.lineups, d.clock, d.at], [1, { on: [1, 7] }, null, null, 63, null]);
});

test("bàn thắng không bao giờ nhiều hơn tỉ số của nguồn chính, và thiếu thì nói thiếu", () => {
  const d = detail([event(71, "goal", "away"), event(80, "goal", "home"), event(12, "goal", "home")]);
  assert.deepEqual(goals(matchBoard(d, [2, 1], true)), [[12, "home", "1-0"], [71, "away", "1-1"], [80, "home", "2-1"]]);
  assert.deepEqual(goals(matchBoard(d, [1, 1], false)), [[12, "home", "1-0"], [71, "away", "1-1"]]);
  assert.deepEqual(goals(matchBoard(d, null, false)), []);
  assert.deepEqual(matchBoard(d, [3, 1], true).unnamed, [1, 0]);
});

test("phản lưới: chỉ đổi bên khi đổi xong mới khớp tỉ số", () => {
  const d = detail([event(30, "own", "home")]);
  assert.deepEqual(goals(matchBoard(d, [0, 1], true)), [[30, "away", "0-1"]]);
  assert.deepEqual(goals(matchBoard(d, [1, 0], true)), [[30, "home", "1-0"]]);
});

test("trục thời gian cộng bù giờ từng hiệp; trận đang đá chỉ tới phút nguồn trả lời", () => {
  const d = detail([event(45, "yellow", "home", { x: 3 }), event(46, "yellow", "away"), event(90, "goal", "home", { x: 5 })], { clock: 90 });
  const b = matchBoard(d, [1, 0], true);
  assert.deepEqual([b.half, b.end, b.upTo, b.events.map((e) => e.at)], [48, 98, 98, [48, 49, 98]]);
  assert.equal(matchBoard(detail([event(9, "yellow", "home")], { clock: 63 }), [0, 0], false).upTo, 63);
  assert.deepEqual([20, 47.2, 48.5, 60, 98].map((t) => clockText(t, 48)), ["20’", "45+3’", "45’", "57’", "90+5’"]);
});

const row = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ i: from + i, n: `C. Thủ${from + i}`, no: from + i }));
const lineup = (from: number): Lineup => ({ formation: "4-4-2", rows: [row(from, 1), row(from + 1, 4), row(from + 5, 4), row(from + 9, 2)], bench: [{ i: from + 20, n: "D. Bị", no: 20 }] });
test("sân: thẻ, bàn đi theo người; thay người thì người vào đứng đúng chỗ người ra; phản lưới gắn cho người đá phản", () => {
  const d = detail([event(5, "yellow", "home", { pi: 3 }), event(60, "sub", "home", { pi: 3, q: "Bị khác cách viết", qi: 21 }), event(70, "goal", "home", { pi: 21 }), event(75, "own", "home", { pi: 102, p: "x" })], { lineups: { home: lineup(1), away: lineup(101) } });
  const b = matchBoard(d, [2, 0], true), at = (t: number) => pitchSpots(d.lineups!.home, "home", b.events, t)[2]!;
  assert.deepEqual([at(10).i, at(10).marks.yellow], [3, true]);
  assert.deepEqual([at(65).n, at(65).no, at(65).marks.yellow, at(65).marks.off, at(65).marks.on], ["D. Bị", 20, false, "Thủ3", "60’"]);
  assert.equal(at(90).marks.goals, 1);
  assert.equal(pitchSpots(d.lineups!.away, "away", b.events, 90)[1]!.marks.own, 1);
  assert.equal(pitchSpots(d.lineups!.home, "home", b.events, 90).length, 11);
  assert.equal(nameOf(d, "Bị khác cách viết", 21), "D. Bị");
});

test("tên trên áo gọn", () => {
  assert.deepEqual(["J. Strand Larsen", "Yeremy Pino", "Raphinha", "V. van Dijk", "Vinícius Jr", "J. P. Mateta"].map(shirtName), ["Larsen", "Pino", "Raphinha", "van Dijk", "Vinícius Jr", "Mateta"]);
});

test("lớp đệm biên giữ đúng thời hạn; chỉ hỏi quanh giờ đá", () => {
  assert.equal(ttlOf(detailPath(170)), DETAIL_TTL);
  assert.equal(ttlOf("/chi-tiet-tran/abc"), null);
  const k = "2026-12-28T18:00:00Z", t = Date.parse(k);
  assert.deepEqual([-61, -59, 0, 269, 271].map((m) => detailWindow(k, t + m * 60_000)), [false, true, true, true, false]);
});
