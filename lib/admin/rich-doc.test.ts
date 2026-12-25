import assert from "node:assert/strict";
import { test } from "node:test";
import { fromDoc, toDoc } from "./rich-doc.ts";

test("mở bài trong ô soạn rồi lưu lại: chuỗi không đổi", () => {
  const text = [
    "Arsenal có {{Điểm của Arsenal}} điểm, xem [trang **Arsenal**](/vi/doi/arsenal) và **{{Hạng}}**.", "- một\n- [hai](https://a.com/b)", "1. thứ nhất\n2. _thứ hai_",
    '::chart {"title":"Điểm hai đội","facts":["Điểm của Arsenal","Điểm của Fulham"]}', '::indicator {"slug":"cpi"}', "Đoạn cuối 2–1 (57%).",
  ].join("\n\n");
  assert.equal(fromDoc(toDoc(text, true), true), text);
  assert.equal(fromDoc(toDoc("", true), true), "");
  assert.equal(fromDoc(toDoc("Có {{Điểm}} điểm\nsau 17 vòng", false), false), "Có {{Điểm}} điểm sau 17 vòng");
});

test("liên kết dán từ nơi khác mà không an toàn thì chỉ còn chữ", () => {
  assert.equal(fromDoc({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "bấm", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }] }, true), "bấm");
});
