import assert from "node:assert/strict";
import { test } from "node:test";
import { blockText, chartRows, figuresOf, hrefsOf, imageUrl, measure, parseBlock, parseInline, photosOf, plainBody, readImage, readTable, renameFact, safeHref, splitBlocks, type Run, writeBlock, writeInline, youtubeId } from "./rich.ts";

const facts = [{ label: "Điểm của Arsenal", value: "42" }, { label: "Điểm của Fulham", value: "21" }, { label: "Xác suất Arsenal thắng (Radar AI)", value: "57%" }, { label: "Tỉ số", value: "2–1" }];

test("bài cũ đọc ra đúng như trước khi có định dạng", () => {
  for (const s of ["Arsenal thắng 2-1 (57%), hơn 5 * 3 điểm.", "Giá 1.234,5 tỉ [chưa kiểm]", "Hết giờ: 90+4'", "A - B gặp nhau", "{một} và {{", "Mùa 2026. Đội nhà", "C:\\thu"]) assert.equal(blockText(s, []), s);
});

test("đọc rồi ghi lại không đổi nghĩa", () => {
  for (const s of ["Có **đậm** và _nghiêng_, **cả _hai_ kiểu**.", "Xem [trang **Arsenal**](/vi/doi/arsenal) và {{Điểm của Arsenal}} điểm", "- một\n- **hai**", "1. một\n2. hai"]) {
    const b = parseBlock(s);
    assert.ok(b.type !== "broken");
    assert.equal(writeBlock(b), s);
  }
  const odd: Run[] = [{ text: "a*b_c [d] {{e}} \\f" }, { text: "đậm", bold: true }, { text: "đậm nghiêng", bold: true, italic: true }, { text: "nghiêng", italic: true }];
  assert.deepEqual(parseInline(writeInline(odd)), odd);
  for (const text of ["- gạch đầu dòng nhưng là đoạn chữ", "1. cũng vậy", "::image giả"]) {
    const s = writeBlock({ type: "p", runs: [{ text }] });
    assert.deepEqual(parseBlock(s), { type: "p", runs: [{ text }] });
  }
});

test("chỉ nhận liên kết trong trang và https", () => {
  for (const ok of ["/vi/bong-da", "/en", "https://www.premierleague.com/a?b=1#c"]) assert.equal(safeHref(ok), ok);
  for (const bad of ["javascript:alert(1)", " JaVaScRiPt:x", "//evil.com", "http://a.com", "/api/x", "https://a", "https://a@b.com/x", "data:text/html,x", "/vi/a b", "/vi\\evil"]) assert.equal(safeHref(bad), null, bad);
  assert.deepEqual(parseInline("[bấm](javascript:alert(1)"), [{ text: "bấm" }]);
  assert.equal(writeInline([{ text: "x", href: "javascript:1" }]), "x");
});

test("con số trong câu lấy từ bảng dữ kiện, sửa bảng là câu đổi", () => {
  const s = "Arsenal có {{Điểm của Arsenal}} điểm.";
  assert.equal(blockText(s, facts), "Arsenal có 42 điểm.");
  assert.equal(blockText(s, [{ label: "Điểm của Arsenal", value: "45" }]), "Arsenal có 45 điểm.");
  const text = `${s}\n\n::chart ${JSON.stringify({ title: "Điểm", facts: ["Điểm của Arsenal", "Điểm của Fulham"] })}\n\nĐoạn khác.`;
  const renamed = renameFact(text, "Điểm của Arsenal", "Điểm Arsenal");
  assert.match(renamed, /\{\{Điểm Arsenal\}\}/);
  assert.deepEqual(parseBlock(splitBlocks(renamed)[1]!), { type: "figure", figure: { kind: "chart", title: "Điểm", facts: ["Điểm Arsenal", "Điểm của Fulham"] } });
});

test("danh sách giữ từng dòng, đoạn thường gộp dòng", () => {
  assert.deepEqual(splitBlocks("một\nhai\n\n- a\n- b\n\n\n"), ["một hai", "- a\n- b"]);
});

test("biểu đồ chỉ vẽ số cùng đơn vị, có trong bảng", () => {
  const ok = chartRows(["Điểm của Arsenal", "Điểm của Fulham"], facts, "vi");
  assert.ok("rows" in ok);
  assert.deepEqual(ok.rows.map((r) => r.share), [1, 0.5]);
  for (const labels of [["Điểm của Arsenal"], ["Điểm của Arsenal", "Không có"], ["Điểm của Arsenal", "Xác suất Arsenal thắng (Radar AI)"], ["Điểm của Arsenal", "Tỉ số"]]) assert.ok("problem" in chartRows(labels, facts, "vi"), labels.join());
  const p = chartRows(["a", "b"], [{ label: "a", value: "57%" }, { label: "b", value: "20%" }], "vi");
  assert.ok("rows" in p && p.rows[0]!.share === 0.57, "phần trăm vẽ trên thang 100");
  assert.deepEqual(measure("1.234,5 tỉ", "vi"), { n: 1234.5, unit: "|tỉ" });
  assert.deepEqual(measure("€1,234.5", "en"), { n: 1234.5, unit: "€|" });
  assert.equal(measure("-3%", "vi"), null);
});

test("hình hỏng hoặc ảnh ở nơi khác không được nhận", () => {
  const image = { file: `${"a".repeat(32)}-1600.webp`, w: 1600, h: 900, alt: "Khán đài", caption: "", credit: "Lan", rights: "own", source: "" };
  assert.equal(parseBlock(`::image ${JSON.stringify(image)}`).type, "figure");
  for (const bad of [{ ...image, file: "https://evil.com/a.webp" }, { ...image, file: "../x.webp" }, { ...image, rights: "chưa rõ" }, { ...image, w: 0 }]) assert.equal(parseBlock(`::image ${JSON.stringify(bad)}`).type, "broken");
  assert.equal(parseBlock("::chart {hỏng").type, "broken");
  assert.equal(imageUrl("https://x.supabase.co/", image.file, 800), `https://x.supabase.co/storage/v1/object/public/bai-viet/${"a".repeat(32)}-800.webp`);
});

test("bản chữ thường của cả bài: không còn ký hiệu, số đoạn giữ nguyên", () => {
  const body = { answer_box: "Có {{Điểm của Arsenal}} điểm", sections: [{ layer: "data" as const, heading: "A", paragraphs: ["**x** [y](/vi/bong-da)", `::indicator {"slug":"cpi"}`] }], key_numbers: facts.map((f, i) => ({ ...f, fact_path: `facts.${i}` })), faq: [] };
  const plain = plainBody(body);
  assert.equal(plain.answer_box, "Có 42 điểm");
  assert.deepEqual(plain.sections[0]!.paragraphs, ["x y", ""]);
  assert.deepEqual(hrefsOf(body), ["/vi/bong-da"]);
  assert.deepEqual(figuresOf(body), [{ kind: "indicator", slug: "cpi" }]);
});

test("đường dẫn YouTube, bảng dán, ảnh dùng lại", () => {
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3s", "https://youtu.be/dQw4w9WgXcQ?si=x", "youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/watch?app=x&v=dQw4w9WgXcQ"]) assert.equal(youtubeId(u), "dQw4w9WgXcQ");
  for (const u of ["https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/ngan", "https://www.youtube.com/@kenh"]) assert.equal(youtubeId(u), null);
  assert.deepEqual(readTable("| A | B |\n|---|---|\n| 1 | 2 |"), { head: ["A", "B"], rows: [["1", "2"]] });
  assert.equal(readTable("một dòng"), null);
  const image = { kind: "image", file: `${"a".repeat(32)}-1600.webp`, w: 1600, h: 900, alt: "Khán đài kín chỗ", caption: "", credit: "Lan", rights: "own", source: "" };
  assert.equal(readImage({ ...image, file: "https://evil.com/a.png" }), null);
  const { kind: _kind, ...rest } = image; void _kind;
  assert.equal(photosOf([{ cover: image as never, sections: [{ layer: "data", heading: "", paragraphs: [`::image ${JSON.stringify(rest)}`] }] }, {}]).length, 1);
});

test("khối hỏng hay không an toàn thì không ra trang", () => {
  for (const s of ['::video {"id":"x"}', '::page {"href":"https://evil.com","title":"x"}', '::page {"href":"//evil.com","title":"x"}', '::table {"title":"x","head":["a"],"rows":[["1"]]}', '::table {"title":"x","head":["a","b"],"rows":[["1"]]}']) assert.equal(parseBlock(s).type, "broken");
  assert.deepEqual(hrefsOf({ sections: [{ layer: "data", heading: "", paragraphs: ['::page {"href":"/vi/bong-da","title":"x","note":""}'] }] }), ["/vi/bong-da"]);
});
