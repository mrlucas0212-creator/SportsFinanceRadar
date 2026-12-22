import assert from "node:assert/strict";
import test from "node:test";
import { escapeXml, formatDate, jsonLd, parseBody } from "./text.ts";

test("parseBody tách đoạn và tiêu đề", () => {
  assert.deepEqual(parseBody("Mở bài\r\n\r\n## Mục 1\nĐoạn liền\n\n\nKết"), [
    { type: "paragraph", text: "Mở bài" },
    { type: "heading", text: "Mục 1" },
    { type: "paragraph", text: "Đoạn liền" },
    { type: "paragraph", text: "Kết" },
  ]);
  assert.deepEqual(parseBody("  \n\n "), []);
});

test("escapeXml thoát đủ ký tự", () => {
  assert.equal(escapeXml(`<a & "b" 'c'>`), "&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;");
});

test("jsonLd không để lọt thẻ đóng script", () => {
  const out = jsonLd({ t: "</script><script>x" });
  assert.ok(!out.includes("<"));
  assert.deepEqual(JSON.parse(out), { t: "</script><script>x" });
});

test("formatDate theo giờ Việt Nam", () => {
  assert.match(formatDate("2026-01-01T18:00:00Z"), /^2 /);
});
