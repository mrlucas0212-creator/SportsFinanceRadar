import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";

/** Hai phiên làm song song từng cùng lấy số 0051. Hai tệp đó độc lập và đã chạy nên giữ; từ nay mỗi số chỉ một tệp. */
const KNOWN = new Set(["0051"]);

test("mỗi migration một số riêng, tệp nào cũng có bản hoàn tác", () => {
  const files = readdirSync(new URL("../supabase/migrations", import.meta.url)).filter((f) => f.endsWith(".sql"));
  const up = files.filter((f) => !f.endsWith(".down.sql"));
  const numbers = up.map((f) => f.slice(0, 4));
  assert.deepEqual([...new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i))].filter((n) => !KNOWN.has(n)), [], "trùng số: đổi tệp chưa gộp sang số kế tiếp");
  for (const f of up) assert.ok(files.includes(f.replace(/\.sql$/, ".down.sql")), `${f} thiếu bản hoàn tác`);
});
