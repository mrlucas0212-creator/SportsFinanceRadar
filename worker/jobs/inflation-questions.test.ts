import assert from "node:assert/strict";
import { test } from "node:test";
import { pastMoves, runInflation, type InflationStore, type NewInflationQuestion } from "./inflation-questions.ts";

// Chỉ số giá giả: tăng đều, có nhịp mùa vụ và nhiễu nhỏ.
const fake = (n: number, end = "2026-11") => Array.from({ length: n }, (_, i) => {
  const at = Number(end.slice(0, 4)) * 12 + Number(end.slice(5)) - n + i;
  return { period: `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}-01`, value: 200 * Math.exp(0.002 * i + 0.003 * Math.sin((at * Math.PI) / 6) + 0.001 * Math.sin(i * 7)) };
});
const params = { years: 10, recent: 12, carry: 0.5, spread: 120 };
function setup(over: Partial<InflationStore> = {}, now = "2026-12-28T17:00:00Z", rows = fake(263)) {
  const opened: NewInflationQuestion[] = [], lines: string[] = [];
  const store: InflationStore = { primaryModel: async () => ({ id: 4, params }), indicatorId: async () => 2, observed: async () => rows, settle: async () => 0, openTarget: async () => null, open: async (q) => { opened.push(q); return 1; }, ...over };
  return { opened, lines, run: () => runInflation({ store, now: () => Date.parse(now), log: (l) => lines.push(l) }) };
}

test("mở câu cho tháng kế tiếp, chốt đúng giờ công bố, đủ bảy mốc và mốc so", async () => {
  const s = setup();
  await s.run();
  const q = s.opened[0]!;
  assert.deepEqual([q.target_period, q.closes_at, q.slug_en, q.rows.length], ["2026-12-01", "2027-01-13T13:30:00.000Z", "us-inflation-2026-12", 7]);
  assert.ok(q.rows.every((r, i) => r.p > 0 && r.p < 1 && r.baseline > 0 && r.baseline < 1 && (i === 0 || (r.p <= q.rows[i - 1]!.p && r.baseline <= q.rows[i - 1]!.baseline))));
  assert.match(q.title_vi, /tháng 12\/2026/);
  const again = setup();
  await again.run();
  assert.deepEqual(again.opened, s.opened, "lặp lại được");
});

test("không mở khi đang chờ, quá giờ, thiếu lịch, thiếu lịch sử hay thiếu tháng cần so", async () => {
  const none = async (s: ReturnType<typeof setup>, why: RegExp) => { await s.run(); assert.equal(s.opened.length, 0); assert.match(s.lines.join("\n"), why); };
  await none(setup({ openTarget: async () => "2026-12-01" }), /chờ kết quả/);
  await none(setup({}, "2027-01-13T13:30:00Z"), /đã qua giờ/);
  await none(setup({}, "2027-12-20T00:00:00Z", fake(263, "2027-11")), /chưa có ngày công bố/);
  await none(setup({}, undefined, fake(35)), /cần 240/);
  await none(setup({}, undefined, fake(263).filter((r) => r.period !== "2025-12-01")), /thiếu tháng/);
  await none(setup({ primaryModel: async () => null }), /chưa đăng ký/);
  await assert.rejects(setup({ primaryModel: async () => ({ id: 4, params: { years: 10 } }) }).run(), /thiếu cấu hình/);
});

test("mức đổi đã thấy: bỏ qua tháng nguồn không công bố", () => {
  const rows = fake(30).map((r) => ({ month: r.period.slice(0, 7), index: r.value }));
  assert.equal(pastMoves(rows).length, 17);
  assert.equal(pastMoves(rows.filter((r) => r.month !== "2026-05")).length, 15);
});
