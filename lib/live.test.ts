import assert from "node:assert/strict";
import { test } from "node:test";
import { inPlayWindow, lateRange, lateWindow, liveRange, liveView, parseLive, shownStatus } from "./live.ts";

test("cửa sổ trận: từ hai phút trước giờ bóng lăn tới bốn tiếng sau; chỉ có ngày dự kiến thì không", () => {
  const k = "2026-12-26T12:30:00Z", t = Date.parse(k), m = 60_000;
  assert.deepEqual([-3, -2, 0, 105, 240, 241].map((x) => inPlayWindow(k, t + x * m)), [false, true, true, true, true, false]);
  assert.equal(inPlayWindow(k, t, false), true, "chưa chốt nhưng đã có giờ cụ thể");
  assert.equal(inPlayWindow("2026-12-26T00:00:00+00:00", Date.parse("2026-12-26T01:00:00Z"), false), false);
});

test("câu trả lời sai dạng thì bỏ, trận sai dạng thì bỏ riêng trận đó", () => {
  assert.equal(parseLive(null), null);
  assert.equal(parseLive("<html>"), null);
  assert.equal(parseLive({ matches: [] }), null);
  const ok = { id: 1, status: "live", score: [1, 0] };
  assert.deepEqual(parseLive({ at: "x", matches: [ok, { id: 2, status: "lạ", score: null }, { id: 3, status: "live", score: [1] }, { id: 4, status: "live", score: [1, -1] }, { id: 5, status: "live", score: null }] })!.matches.map((m) => m.id), [1, 5]);
});

test("chỉ thay bản dựng sẵn khi trận đang đá hoặc đã có kết quả", () => {
  assert.equal(liveView(undefined), null);
  assert.equal(liveView({ id: 1, status: "scheduled", score: null }), null);
  assert.equal(liveView({ id: 1, status: "finished", score: null }), null, "kết thúc mà chưa có tỉ số thì chưa nói gì");
  assert.deepEqual(liveView({ id: 1, status: "live", score: [0, 0] }), { kind: "playing", score: [0, 0] });
  assert.deepEqual(liveView({ id: 1, status: "halftime", score: [2, 1] }), { kind: "break", score: [2, 1] });
  assert.deepEqual(liveView({ id: 1, status: "finished", score: [2, 1] }), { kind: "done", score: [2, 1] });
});

test("mốc tỉ số đi kèm trận: mốc sai dạng thì bỏ riêng mốc đó; trận không có mốc thì giữ nguyên", () => {
  const good = { status: "live", score: [1, 0], at: "2026-12-29T20:00:00Z" };
  const got = parseLive({ at: "x", matches: [{ id: 1, status: "live", score: [1, 0], moments: [good, { ...good, at: "?" }] }, { id: 2, status: "live", score: [0, 0], moments: "lạ" }, { id: 3, status: "live", score: null }] })!.matches;
  assert.deepEqual(got.map((m) => m.moments), [[good], [], undefined]);
});

test("phút thi đấu và người ghi bàn: sai dạng thì bỏ riêng phần đó", () => {
  const at = "2026-12-29T20:00:00Z", goal = { s: 0, t: "goal", n: "Saka", m: "12’" };
  const got = parseLive({ at: "x", matches: [{ id: 1, status: "live", score: [1, 0], clock: { m: 67, at }, key: [goal, { ...goal, s: 2 }, { ...goal, t: "lạ" }, null] }, { id: 2, status: "live", score: [0, 0], clock: { m: -1, at }, key: "lạ" }, { id: 3, status: "live", score: [0, 0], clock: { m: 5, at: "?" } }] })!.matches;
  assert.deepEqual(got.map((m) => [m.clock, m.key]), [[{ m: 67, at }, [goal]], [undefined, undefined], [undefined, undefined]]);
});

test("nguồn chính báo hết trận chậm: trang theo nguồn nhanh khi lời báo đã giữ được một lúc", () => {
  const now = Date.parse("2027-01-01T14:30:00Z"), ago = (s: number) => new Date(now - s * 1000).toISOString();
  assert.deepEqual([shownStatus("live", ago(60), now), shownStatus("live", ago(10), now), shownStatus("live", null, now), shownStatus("live", undefined, now)], ["finished", "live", "live", "live"]);
  // Trận hoãn hay chưa đá thì nguồn nhanh không đổi được.
  assert.deepEqual([shownStatus("postponed", ago(600), now), shownStatus("scheduled", ago(600), now), shownStatus("finished", ago(600), now)], ["postponed", "scheduled", "finished"]);
});

test("trận quá bốn tiếng được hỏi lại tới hết một ngày, nối liền khung giờ trận và không chồng", () => {
  const k = "2027-01-01T12:30:00.000Z", t = Date.parse(k), h = 3_600_000;
  assert.deepEqual([2, 4, 4.1, 24, 24.1].map((x) => [inPlayWindow(k, t + x * h), lateWindow(k, t + x * h)]), [[true, false], [true, false], [false, true], [false, true], [false, false]]);
  assert.equal(lateRange(t).to, liveRange(t).from);
});
