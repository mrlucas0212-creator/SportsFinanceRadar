import assert from "node:assert/strict";
import { test } from "node:test";
import { movesOf, pastShare, runFedMeetings, settled, type FedMeeting, type FedStore, type NewFedQuestion } from "./fed-questions.ts";

// Lịch họp, mức lãi suất và tham số đều là giả.
const past = (n: number): FedMeeting[] => Array.from({ length: n }, (_, i) => ({ meeting: new Date(Date.UTC(2020, i, 5)).toISOString().slice(0, 10), upper: 2 + (i % 4 === 0 ? 0.25 : 0), question_id: null, bill_yield: 2.1 + 0.1 * Math.sin(i) }));
const ahead = (...days: string[]): FedMeeting[] => days.map((meeting) => ({ meeting, upper: null, question_id: null, bill_yield: null }));
const NOW = Date.parse("2030-01-10T17:00:00Z");

function setup(over: Partial<FedStore> & { list?: FedMeeting[] } = {}) {
  const list = over.list ?? [...past(40), ...ahead("2030-02-01", "2030-03-20", "2030-05-01")];
  const opened: NewFedQuestion[] = [], lines: string[] = [];
  const store: FedStore = {
    primaryModel: async () => ({ id: 9, params: { decay: 0.5, ridge: 3 } }), settle: async () => 0, recordYields: async () => 0, meetings: async () => list,
    latestTarget: async () => ({ period: "2030-01-09", value: 2 }), open: async (q) => { opened.push(q); return 5; }, ...over,
  };
  return { opened, lines, run: (now = NOW) => runFedMeetings({ store, now: () => now, log: (l) => lines.push(l) }) };
}

test("chuỗi mức ra chuỗi quyết định, thay đổi ngoài lịch gộp vào cuộc kế tiếp", () => {
  assert.deepEqual(movesOf([2, 2.25, 2.25, 1]), [1, 0, -1]);
  const s = pastShare([0, 0, 1]);
  assert.ok(Math.abs(s.cut - 1 / 12) < 1e-12 && Math.abs(s.hold - 7 / 12) < 1e-12 && Math.abs(s.cut + s.hold + s.hike - 1) < 1e-12);
});

test("ba con số cộng đúng bằng 1 và không có số 0", () => {
  for (const p of [{ cut: 1 / 3, hold: 1 / 3, hike: 1 / 3 }, { cut: 0, hold: 1, hike: 0 }, { cut: 0.0000004, hold: 0.4999998, hike: 0.4999998 }]) {
    const s = settled(p);
    assert.equal(Math.round((s.cut + s.hold + s.hike) * 1e6), 1e6);
    assert.ok(Math.min(s.cut, s.hold, s.hike) >= 0.001);
  }
});

test("mở câu cho cuộc họp kế tiếp, kèm mốc so sánh", async () => {
  const s = setup();
  await s.run();
  const q = s.opened[0]!;
  assert.equal(s.opened.length, 1);
  assert.deepEqual([q.meeting, q.slug_en, q.model_version_id, q.rows.map((r) => r.move)], ["2030-02-01", "fed-2030-02-01", 9, [-1, 0, 1]]);
  assert.match(q.title_vi, /01\/02\/2030/);
  assert.match(q.title_en, /1 February 2030/);
  for (const k of ["p", "baseline"] as const) assert.equal(Math.round(q.rows.reduce((a, r) => a + r[k], 0) * 1e6), 1e6);
  assert.ok(!s.lines.some((l) => l.includes("::warning::")));
});

test("không mở khi đã có câu, đã tới ngày họp, chưa có engine, hay Fed vừa đổi ngoài lịch", async () => {
  const taken = setup({ list: [...past(40), { meeting: "2030-02-01", upper: null, question_id: 3, bill_yield: null }, ...ahead("2030-03-20", "2030-05-01")] });
  await taken.run();
  const late = setup();
  await late.run(Date.parse("2030-02-01T00:00:00Z"));
  const none = setup({ primaryModel: async () => null });
  await none.run();
  const moved = setup({ latestTarget: async () => ({ period: "2030-01-09", value: 1.5 }) });
  await moved.run();
  assert.deepEqual([taken, late, none, moved].map((s) => s.opened.length), [0, 0, 0, 0]);
  assert.ok(moved.lines.some((l) => l.startsWith("::warning::")));
});

test("lịch sắp hết thì nhắc; tham số thiếu thì dừng với lỗi", async () => {
  const s = setup({ list: [...past(40), ...ahead("2030-02-01")] });
  await s.run();
  assert.ok(s.lines.some((l) => l.includes("chỉ còn 1 cuộc")) && s.opened.length === 1);
  await assert.rejects(setup({ primaryModel: async () => ({ id: 9, params: {} }) }).run(), /thiếu cấu hình/);
});

test("phiên bản có lợi suất: dùng số sau cuộc họp gần nhất, thiếu thì chờ", async () => {
  const primaryModel = async () => ({ id: 9, params: { decay: 0.5, ridge: 3, yield: "6m" } });
  const last = (bill_yield: number | null) => past(40).map((m, i) => (i === 39 ? { ...m, bill_yield } : m));
  const run = async (y: number | null) => { const s = setup({ primaryModel, list: [...last(y), ...ahead("2030-02-01", "2030-03-20", "2030-05-01")] }); await s.run(); return s; };
  const [low, high, none] = [await run(1.5), await run(3), await run(null)];
  assert.ok(low.opened[0]!.uses_yield && low.opened[0]!.rows.length === 3);
  assert.notDeepEqual(low.opened[0]!.rows.map((r) => r.p), high.opened[0]!.rows.map((r) => r.p));
  assert.equal(none.opened.length, 0);
  assert.ok(none.lines.some((l) => l.includes("chưa có lợi suất")));
  const plain = setup();
  await plain.run();
  assert.equal(plain.opened[0]!.uses_yield, false);
  await assert.rejects(setup({ primaryModel: async () => ({ id: 9, params: { decay: 0.5, ridge: 3, yield: "2y" } }) }).run(), /lợi suất lạ/);
});
