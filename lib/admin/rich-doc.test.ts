import assert from "node:assert/strict";
import { test } from "node:test";
import { fromDoc, pasteDoc, splitDoc, toDoc } from "./rich-doc.ts";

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

test("tiêu đề nhỏ, ghi chú, bảng, trích dẫn, video, thẻ trang: mở ra rồi lưu lại không đổi", () => {
  const text = [
    "### Vì sao sân nhà quan trọng", "::note-key Có {{Điểm}} điểm.", "::note-how Đọc **thế nào**.", '::table {"title":"So hai đội","head":["Chỉ số","A","B"],"rows":[["Điểm","{{Điểm}}","14"]]}',
    '::quote {"text":"Chúng tôi chơi tốt","who":"HLV","source":"https://a.com/b"}', '::video {"id":"dQw4w9WgXcQ","title":"Tóm tắt trận"}', '::page {"href":"/vi/bong-da","title":"Bóng đá","note":""}', "\\# không phải tiêu đề",
  ].join("\n\n");
  assert.equal(fromDoc(toDoc(text, true), true), text);
});

test("dán cả bài kiểu ghi chú: tiêu đề lớn cắt thành phần, danh sách và bảng giữ dạng", () => {
  const cut = splitDoc(pasteDoc("Mở bài.\n## Phần một\nĐoạn đầu:\n* ý một\n* ý hai\n### Nhỏ\nchữ **đậm**\n\n## Phần hai\nHết.")!)!;
  assert.equal(cut.before, "Mở bài.");
  assert.deepEqual(cut.parts, [{ heading: "Phần một", text: "Đoạn đầu:\n\n- ý một\n- ý hai\n\n### Nhỏ\n\nchữ **đậm**" }, { heading: "Phần hai", text: "Hết." }]);
  assert.equal(pasteDoc("Một đoạn chữ thường 2–1.\n\nĐoạn hai."), null);
  assert.equal(splitDoc(toDoc("Không có tiêu đề lớn", true)), null);
  assert.match(fromDoc(pasteDoc("Đội\tĐiểm\nEverton\t18\nSunderland\t14")!, true), /^::table .*"head":\["Đội","Điểm"\],"rows":\[\["Everton","18"\],\["Sunderland","14"\]\]/);
});
