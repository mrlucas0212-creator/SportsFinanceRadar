import assert from "node:assert/strict";
import { test } from "node:test";
import { describeStorage, FREE_LIMIT_BYTES } from "./storage.ts";

const MB = 1024 * 1024;
const report = (bytes: number, pruned = 0) => ({ pruned_raw: pruned, pruned_jobs: 0, database_bytes: bytes, tables: [{ name: "raw_payloads", bytes: bytes / 2 }, { name: "matches", bytes: bytes / 4 }] });

test("dung lượng thấp: chỉ ghi một dòng, không cảnh báo", () => {
  const { line, warning } = describeStorage(report(50 * MB, 12));
  assert.equal(warning, null);
  assert.match(line, /50\.0 MB trên 500\.0 MB \(10%\)/);
  assert.match(line, /raw_payloads 25\.0 MB/);
  assert.match(line, /đã dọn 12 bản thô/);
});

test("tới 70% trần thì cảnh báo, nêu bảng lớn nhất", () => {
  assert.equal(describeStorage(report(FREE_LIMIT_BYTES * 0.69)).warning, null);
  const { warning } = describeStorage(report(FREE_LIMIT_BYTES * 0.7));
  assert.match(warning ?? "", /70% trần miễn phí/);
  assert.match(warning ?? "", /raw_payloads/);
});
