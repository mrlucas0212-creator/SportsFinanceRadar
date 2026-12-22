import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildLedger, hashOf, LEDGER_HEADER, line, stamp, type LedgerRow } from "./ledger.ts";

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
