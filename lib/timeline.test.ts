import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTimeline, freshGoal, parseMoment, steps, TIMELINE_TEXT, type Moment } from "./timeline.ts";

// Trận và con số là giả.
const K = "2026-12-29T19:30:00Z", at = (min: number) => new Date(Date.parse(K) + min * 60_000).toISOString();
const m = (min: number, status: Moment["status"], h: number, a: number): Moment => ({ status, score: [h, a], at: at(min) });
const kinds = (ms: Moment[], now: number | null = null) => buildTimeline(K, ms, now)!.events.map((e) => `${e.kind}@${e.x} ${e.score.join("-")}`);

test("một trận đủ mốc: bóng lăn, bàn thắng, nghỉ, hiệp hai, kết thúc", () => {
  const rows = [m(6, "live", 0, 0), m(30, "live", 1, 0), m(52, "halftime", 1, 0), m(68, "live", 1, 0), m(90, "live", 1, 1), m(118, "finished", 2, 1)];
  assert.deepEqual(kinds(rows), ["start@0 0-0", "goal@30 1-0", "break@52 1-0", "resume@68 1-0", "goal@90 1-1", "goal@118 2-1", "end@118 2-1"]);
  const t = buildTimeline(K, rows.toReversed(), null)!;
  assert.deepEqual([t.span, t.upTo, t.over, t.breaks], [118, 118, true, [{ from: 52, to: 68 }]]);
  assert.deepEqual(steps(t, 0), [[0, 0], [30, 0], [30, 1], [118, 1], [118, 2], [118, 2]]);
});

test("chỉ có kết quả cuối thì không dựng: trang không biết tỉ số đổi lúc nào", () => {
  assert.equal(buildTimeline(K, [], null), null);
  assert.equal(buildTimeline(K, [m(200, "finished", 2, 1)], null), null);
});

test("nguồn rút bàn thắng, sửa sau trận, hay báo lặp trạng thái", () => {
  assert.deepEqual(kinds([m(5, "live", 1, 0), m(8, "live", 0, 0), m(9, "live", 0, 0)]), ["start@0 0-0", "goal@5 1-0", "fix@8 0-0"]);
  // Sửa vào hôm sau: vẫn kể, nhưng không kéo dài trục và không mở lại trận.
  const t = buildTimeline(K, [m(5, "live", 0, 0), m(110, "finished", 0, 0), m(1500, "finished", 0, 1), m(1510, "live", 0, 1)], null)!;
  assert.deepEqual([t.events.map((e) => e.kind), t.span, t.over, t.score], [["start", "end", "fix"], 110, true, [0, 1]]);
});

test("đang đá: trục dài theo giờ xem, nghỉ giữa hiệp kéo tới bây giờ; bàn mới ghi nhận thì báo trong ba phút", () => {
  const now = (min: number) => Date.parse(at(min)), rows = [m(5, "live", 0, 0), m(40, "live", 0, 2)];
  const t = buildTimeline(K, rows, now(41))!;
  assert.deepEqual([t.span, t.upTo, t.over], [115, 41, false]);
  assert.equal(freshGoal(t, now(41))?.x, 40);
  assert.equal(freshGoal(t, now(44)), null);
  assert.equal(freshGoal(t, null), null);
  assert.deepEqual(buildTimeline(K, [...rows, m(50, "halftime", 0, 2)], now(60))!.breaks, [{ from: 50, to: 60 }]);
  assert.equal(buildTimeline(K, rows, now(150))!.span, 150);
});

test("chữ không nói phút thi đấu hay người ghi bàn; hai bàn một lượt thì nói đúng như vậy", () => {
  const names = { home: "A", away: "B" }, goal = (rows: Moment[]) => buildTimeline(K, rows, null)!.events.find((e) => e.kind === "goal")!;
  assert.equal(TIMELINE_TEXT.vi.event(goal([m(9, "live", 0, 1)]), names), "Bàn cho B");
  assert.equal(TIMELINE_TEXT.vi.event(goal([m(9, "live", 2, 0)]), names), "A có thêm 2 bàn");
  assert.equal(TIMELINE_TEXT.en.event(goal([m(9, "live", 1, 1)]), names), "Both sides scored between two updates");
});

test("mốc sai dạng thì bỏ", () => {
  assert.deepEqual(parseMoment(m(1, "live", 0, 0)), m(1, "live", 0, 0));
  for (const bad of [null, {}, { ...m(1, "live", 0, 0), status: "scheduled" }, { ...m(1, "live", 0, 0), score: [1] }, { ...m(1, "live", 0, 0), score: [-1, 0] }, { ...m(1, "live", 0, 0), at: "x" }]) assert.equal(parseMoment(bad), null);
});
