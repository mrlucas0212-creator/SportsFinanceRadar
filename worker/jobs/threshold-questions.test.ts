import assert from "node:assert/strict";
import { test } from "node:test";
import { closingDay, ecbDaysBetween, isEcbDay, marksAround, pastFrequency, runThresholds, type NewThreshold, type Observed, type OpenThreshold, type ThresholdRow, type ThresholdStore } from "./threshold-questions.ts";

const DAY = 86_400_000;
const at = (s: string) => Date.parse(s);
// Cấu hình và giá trị giả.
const PARAMS = { window: 40, iterations: 500 };
/** `n` kỳ kết thúc ở `end`, dao động qua lại quanh 1,07. */
function series(end: string, n = 80): Observed[] {
  const out: Observed[] = [];
  for (let t = at(end); out.length < n; t -= DAY) if (isEcbDay(t)) out.push({ period: new Date(t).toISOString().slice(0, 10), value: 1.07 + 0.004 * Math.sin(out.length * 1.7) });
  return out.reverse();
}

function setup(over: Partial<ThresholdStore> = {}, end = "2026-12-24") {
  const opened: NewThreshold[] = [], recorded: { id: number; period: string; rows: ThresholdRow[] }[] = [];
  const store: ThresholdStore = {
    primaryModel: async () => ({ id: 9, params: PARAMS }), indicatorId: async () => 3, observed: async () => series(end), openThresholds: async () => [],
    resolveThreshold: async () => false, recordThreshold: async (id, _v, period, rows) => (recorded.push({ id, period, rows }), rows.length), openThreshold: async (q) => (opened.push(q), 1), ...over,
  };
  return { opened, recorded, run: (now: string) => runThresholds({ store, now: () => at(now), log: () => {} }) };
}

test("ngày nghỉ của ECB", () => {
  for (const d of ["2027-01-01", "2026-12-25", "2026-12-26", "2027-03-26", "2027-03-29", "2029-03-30", "2027-01-30"]) assert.equal(isEcbDay(at(d)), false, d);
  for (const d of ["2026-12-28", "2026-12-31", "2027-01-29", "2027-03-30"]) assert.equal(isEcbDay(at(d)), true, d);
  assert.equal(ecbDaysBetween("2026-12-24", "2026-12-31"), 4);
});

test("ngày chốt là ngày công bố cuối tháng, bỏ qua tháng sắp hết và ngày nghỉ", () => {
  assert.equal(closingDay("2026-12-24"), "2027-01-29");
  assert.equal(closingDay("2027-01-29"), "2027-02-26");
  assert.equal(closingDay("2029-02-28"), "2029-03-29", "thứ Sáu tuần Thánh 30/3/2029 không có tỉ giá");
});

test("mốc tròn, không dính sai số dấu phẩy động", () => {
  assert.deepEqual(marksAround(1.0695, 0.01, 3), [1.04, 1.05, 1.06, 1.07, 1.08, 1.09, 1.1]);
});

test("mốc so là tần suất đã thấy, không bao giờ 0 hay 1", () => {
  const p = pastFrequency([1, 1.1, 1, 1.1, 1], 1, [0.5, 1.05, 2]);
  assert.deepEqual(p.map((x) => Math.round(x * 1000) / 1000), [0.833, 0.5, 0.167]);
});

test("không có câu nào mở thì mở câu cuối tháng, kèm mốc so", async () => {
  const s = setup();
  await s.run("2026-12-26T17:00:00Z");
  const q = s.opened[0]!;
  assert.equal(s.opened.length, 1);
  assert.equal(q.closes_at, "2027-01-29T00:00:00Z");
  assert.equal(q.slug_vi, "eur-usd-2027-01-29");
  assert.match(q.title_vi, /29\/01\/2027/);
  assert.match(q.title_en, /29 January 2027/);
  assert.equal(q.rows.length, 7);
  assert.ok(q.rows.every((r, i) => r.baseline !== undefined && r.p > 0 && r.p < 1 && (i === 0 || r.p <= q.rows[i - 1]!.p)));
});

test("câu đang mở: ghi theo số mới nhất, không mở câu thứ hai", async () => {
  const open: OpenThreshold = { id: 5, closes_on: "2027-01-29", thresholds: [1.06, 1.07] };
  const s = setup({ openThresholds: async () => [open] });
  await s.run("2026-12-26T17:00:00Z");
  assert.equal(s.opened.length, 0);
  assert.deepEqual(s.recorded.map((r) => [r.id, r.period, r.rows.map((x) => x.threshold)]), [[5, "2026-12-24", [1.06, 1.07]]]);
});

test("đã tới ngày chốt mà nguồn chưa công bố: chờ, không ghi và không mở", async () => {
  const s = setup({ openThresholds: async () => [{ id: 5, closes_on: "2027-01-29", thresholds: [1.07] }] }, "2027-01-28");
  await s.run("2027-01-29T10:00:00Z");
  assert.deepEqual([s.recorded.length, s.opened.length], [0, 0]);
});

test("đóng xong thì mở ngay câu tháng sau", async () => {
  const s = setup({ openThresholds: async () => [{ id: 5, closes_on: "2027-01-29", thresholds: [1.07] }], resolveThreshold: async () => true }, "2027-01-29");
  await s.run("2027-01-29T17:00:00Z");
  assert.equal(s.recorded.length, 0);
  assert.equal(s.opened[0]!.closes_at, "2027-02-26T00:00:00Z");
});

test("chưa đăng ký engine, thiếu số liệu hay số đã cũ thì không làm gì", async () => {
  for (const [over, end] of [[{ primaryModel: async () => null }, "2026-12-24"], [{ observed: async () => series("2026-12-24", 40) }, "2026-12-24"], [{}, "2026-12-10"]] as const) {
    const s = setup(over, end);
    await s.run("2026-12-26T17:00:00Z");
    assert.equal(s.opened.length + s.recorded.length, 0);
  }
});
