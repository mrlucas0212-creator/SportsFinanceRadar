import assert from "node:assert/strict";
import { test } from "node:test";
import { kbParity } from "./kb-parity.ts";

const url = (loc: string, alt = "") => `<url><loc>https://x.test${loc}</loc>${alt}</url>`;
const alt = '<xhtml:link rel="alternate" hreflang="en" href="https://x.test/en/knowledge/a-en" />';

test("kho song ngữ: đủ cặp thì im, lệch số hoặc thiếu bản kia thì báo", () => {
  const ok = `<urlset>${url("/vi")}${url("/vi/kien-thuc")}${url("/vi/kien-thuc/a", alt)}${url("/en/knowledge/a-en", alt)}</urlset>`;
  assert.deepEqual(kbParity(ok), []);
  const off = `<urlset>${url("/vi/kien-thuc/a", alt)}${url("/en/knowledge/a-en", alt)}${url("/vi/kien-thuc/b")}</urlset>`;
  const got = kbParity(off);
  assert.equal(got.length, 2);
  assert.match(got[0]!, /2 mục tiếng Việt, 1 mục tiếng Anh/);
  assert.match(got[1]!, /vi\/b/);
  assert.deepEqual(kbParity("<urlset></urlset>"), []);
});
