import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildFedLedger, buildLedger, buildThresholdLedger, hashOf, LEDGER_HEADER, line, stamp, type FedLedgerRow, type LedgerRow, type ThresholdLedgerRow } from "./ledger.ts";

// Trận và con số là giả.
const row = (id: number, over: Partial<LedgerRow> = {}): LedgerRow => {
  const r = { id, match_id: 7, match: "a-vs-b", source: "mystic", model_version_id: null, p_home: 0.5, p_draw: 0.25, p_away: 0.25, kickoff_at: "2026-12-26T12:30:00+00:00", locked_at: "2026-12-24T13:24:05.12+00:00", content_hash: "", ...over };
  return { ...r, content_hash: over.content_hash ?? hashOf(r) };
};

test("mốc thời gian về đúng sáu chữ số, chỉ nhận UTC", () => {
  assert.equal(stamp("2026-12-26T12:30:00+00:00"), "2026-12-26T12:30:00.000000Z");
  assert.equal(stamp("2026-12-24T13:24:05.123456Z"), "2026-12-24T13:24:05.123456Z");
  assert.equal(stamp("2026-12-24 13:24:05.1+00"), "2026-12-24T13:24:05.100000Z");
  assert.throws(() => stamp("2026-12-24T20:24:05+07:00"));
});

test("mã băm đúng công thức đã công bố", () => {
  const r = row(1, { model_version_id: 3, source: "model", p_draw: null, p_home: 0.6, p_away: 0.4 });
  const text = "7|model|3|0.600000|-|0.400000|2026-12-26T12:30:00.000000Z|2026-12-24T13:24:05.120000Z";
  assert.equal(r.content_hash, createHash("sha256").update(text).digest("hex"));
  assert.equal(line(r), `1,a-vs-b,7,model,3,0.600000,,0.400000,2026-12-26T12:30:00.000000Z,2026-12-24T13:24:05.120000Z,${r.content_hash}`);
});

test("sổ cái chỉ được dài thêm", () => {
  const first = buildLedger([row(2), row(1)], null);
  assert.deepEqual(first.split("\n").slice(0, 2).map((l) => l.split(",")[0]), ["id", "1"]);
  assert.ok(first.startsWith(LEDGER_HEADER + "\n") && first.endsWith("\n"));
  const next = buildLedger([row(1), row(2), row(3)], first);
  assert.ok(next.startsWith(first));
  assert.throws(() => buildLedger([row(1), row(3)], first), /ở dự đoán 2/, "mất một dòng cũ");
  assert.throws(() => buildLedger([row(1, { p_home: 0.4, p_away: 0.35 }), row(2)], first), /ở dự đoán 1/, "dòng cũ bị đổi");
  // Mô hình thử nghiệm được công bố sau: dòng có id nhỏ hơn xuất hiện muộn, nối vào cuối chứ không chen vào giữa.
  const late = buildLedger([row(2), row(3)], null);
  assert.ok(buildLedger([row(1), row(2), row(3)], late).startsWith(late));
});

test("dòng bị sửa sau khi khoá thì dừng", () => {
  const good = row(1);
  assert.throws(() => buildLedger([{ ...good, p_home: 0.9 }], null), /mã băm không khớp/);
});

test("sổ câu hỏi tài chính: chỉ dài thêm, không nhận dòng ghi sau giờ chốt", () => {
  const chance = (id: number, over: Partial<ThresholdLedgerRow> = {}): ThresholdLedgerRow => ({ id, question: "eur-usd-2027-01-29", threshold: 1.1, model_version_id: 3, probability: 0.25, baseline: null, data_period: "2026-12-24", recorded_at: "2026-12-26T04:17:59.742791+00:00", closes_at: "2027-01-29T00:00:00+00:00", ...over });
  const first = buildThresholdLedger([chance(1, { baseline: 0.3 })], null);
  assert.equal(first.split("\n")[1], "1,eur-usd-2027-01-29,1.1,3,0.250000,0.300000,2026-12-24,2026-12-26T04:17:59.742791Z,2027-01-29T00:00:00.000000Z");
  assert.ok(buildThresholdLedger([chance(2), chance(1, { baseline: 0.3 })], first).startsWith(first));
  assert.throws(() => buildThresholdLedger([chance(1, { baseline: 0.4 })], first), /ở xác suất 1/);
  assert.throws(() => buildThresholdLedger([chance(1, { recorded_at: "2027-01-29T10:00:00+00:00" })], null), /sau giờ chốt/);
});

test("sổ cuộc họp Fed: ghi bằng chữ, chỉ dài thêm, không nhận dòng ghi sau giờ chốt", () => {
  const row = (id: number, over: Partial<FedLedgerRow> = {}): FedLedgerRow => ({ id, question: "fed-2030-02-01", move: -1, model_version_id: 3, probability: 0.25, baseline: 0.3, recorded_at: "2030-01-10T04:17:59.742791+00:00", closes_at: "2030-02-01T00:00:00+00:00", ...over });
  const first = buildFedLedger([row(1)], null);
  assert.equal(first.split("\n")[1], "1,fed-2030-02-01,cut,3,0.250000,0.300000,2030-01-10T04:17:59.742791Z,2030-02-01T00:00:00.000000Z");
  assert.ok(buildFedLedger([row(2, { move: 1 }), row(1)], first).startsWith(first));
  assert.throws(() => buildFedLedger([row(1, { probability: 0.4 })], first), /ở xác suất 1/);
  assert.throws(() => buildFedLedger([row(1, { recorded_at: "2030-02-01T00:00:00+00:00" })], null), /sau giờ chốt/);
});
