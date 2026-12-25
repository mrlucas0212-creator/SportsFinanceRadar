import { parseBlock, parseInline, readTable, splitBlocks, writeBlock, writeInline, type Figure, type Run, type Tone } from "../rich.ts";

/** Đổi qua lại giữa chuỗi lưu trong bài và tài liệu của ô soạn (ProseMirror JSON). Hàm thuần. */
export type Mark = { type: string; attrs?: Record<string, unknown> };
export type Doc = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: Mark[]; content?: Doc[] };

const inline = (runs: Run[]): Doc[] => runs.map((r) => {
  const marks: Mark[] = [...(r.href ? [{ type: "link", attrs: { href: r.href } }] : []), ...(r.bold ? [{ type: "bold" }] : []), ...(r.italic ? [{ type: "italic" }] : [])];
  return { ...(r.fact ? { type: "fact", attrs: { label: r.fact } } : { type: "text", text: r.text }), ...(marks.length > 0 && { marks }) };
});
const paragraph = (runs: Run[]): Doc => ({ type: "paragraph", ...(runs.length > 0 && { content: inline(runs) }) });

export function toDoc(text: string, blocks: boolean): Doc {
  if (!blocks) return { type: "doc", content: [paragraph(parseInline(text.replace(/\s*\n\s*/g, " ")))] };
  const content = splitBlocks(text).map((s): Doc => {
    const b = parseBlock(s);
    if (b.type === "p") return paragraph(b.runs);
    if (b.type === "h3") return { type: "heading", attrs: { level: 3 }, content: inline(b.runs) };
    if (b.type === "note") return { type: "note", attrs: { tone: b.tone }, content: inline(b.runs) };
    if (b.type === "figure") return { type: "figure", attrs: { figure: b.figure } };
    if (b.type === "broken") return { type: "paragraph", content: [{ type: "text", text: s }] };
    return { type: b.type === "ul" ? "bulletList" : "orderedList", content: b.items.map((runs) => ({ type: "listItem", content: [paragraph(runs)] })) };
  });
  return { type: "doc", content: content.length > 0 ? content : [{ type: "paragraph" }] };
}

const runs = (n: Doc): Run[] => (n.content ?? []).flatMap((c): Run[] => {
  const has = (type: string) => c.marks?.some((m) => m.type === type), href = c.marks?.find((m) => m.type === "link")?.attrs?.href;
  const style = { ...(has("bold") && { bold: true as const }), ...(has("italic") && { italic: true as const }), ...(typeof href === "string" && { href }) };
  return c.type === "fact" ? [{ text: "", ...style, fact: String(c.attrs?.label ?? "") }] : c.type === "text" ? [{ text: c.text ?? "", ...style }] : [];
});

export function fromDoc(doc: Doc, blocks: boolean): string {
  if (!blocks) return (doc.content ?? []).map((n) => writeInline(runs(n)).trim()).filter(Boolean).join(" ");
  return (doc.content ?? []).map((n) => {
    if (n.type === "figure") return n.attrs?.figure ? writeBlock({ type: "figure", figure: n.attrs.figure as Figure }) : "";
    if (n.type === "bulletList" || n.type === "orderedList") return writeBlock({ type: n.type === "bulletList" ? "ul" : "ol", items: (n.content ?? []).map((item) => (item.content ?? []).flatMap(runs)) });
    if (n.type === "heading") return writeBlock({ type: "h3", runs: runs(n) });
    if (n.type === "note") return writeBlock({ type: "note", tone: (n.attrs?.tone ?? "key") as Tone, runs: runs(n) });
    return writeBlock({ type: "p", runs: runs(n) });
  }).filter((s) => s.trim()).join("\n\n");
}

/**
 * Tiêu đề lớn (dán từ Word, hoặc lệnh "Phần mới") cắt ô soạn thành nhiều phần của bài. Trả null khi không có gì để cắt.
 * `before`: phần chữ đứng trước tiêu đề đầu tiên, ở lại ô đang soạn.
 */
export function splitDoc(doc: Doc): { before: string; parts: { heading: string; text: string }[] } | null {
  const list = doc.content ?? [], big = (n: Doc) => n.type === "heading" && n.attrs?.level === 2;
  const first = list.findIndex(big);
  if (first < 0) return null;
  const parts: { heading: string; nodes: Doc[] }[] = [];
  for (const n of list.slice(first)) {
    if (big(n)) parts.push({ heading: runs(n).map((r) => r.text).join("").trim(), nodes: [] });
    else parts.at(-1)!.nodes.push(n);
  }
  return { before: fromDoc({ content: list.slice(0, first) }, true), parts: parts.map((p) => ({ heading: p.heading, text: fromDoc({ content: p.nodes }, true) })) };
}

/**
 * Chữ dán vào không kèm định dạng nhưng viết theo kiểu ghi chú ("## Tiêu đề", "- mục", "**đậm**", bảng chép từ Excel).
 * Trả null khi chỉ là chữ thường, để trình soạn tự dán như mọi khi.
 */
export function pasteDoc(raw: string): Doc | null {
  const text = raw.replace(/\r/g, "").replace(/^[ \t]*[*•·][ \t]+/gm, "- ");
  const table = /\t/.test(text) || /^\s*\|.*\|\s*$/m.test(text) ? readTable(text) : null;
  if (table) return { type: "doc", content: [{ type: "figure", attrs: { figure: { kind: "table", title: "", ...table } satisfies Figure } }] };
  if (!/^#{1,4} \S|^- \S|^\d{1,2}\. \S.*\n\d{1,2}\. \S|\*\*\S/m.test(text)) return null;
  // Ghi chú thường không để dòng trống giữa tiêu đề, đoạn và danh sách: tách theo loại dòng.
  const kind = (l: string) => (/^#{1,4} /.test(l) ? "h" : /^- /.test(l) ? "ul" : /^\d{1,2}\. /.test(l) ? "ol" : "p");
  const lines = text.split("\n").map((l) => l.trim());
  const apart = lines.flatMap((l, i) => (i > 0 && l && lines[i - 1] && (kind(l) !== kind(lines[i - 1]!) || kind(l) === "h") ? ["", l] : [l])).join("\n");
  const content = splitBlocks(apart).flatMap((s): Doc[] => {
    const h = s.match(/^(#{1,4}) (.+)$/);
    return h ? [{ type: "heading", attrs: { level: h[1]!.length <= 2 ? 2 : 3 }, content: inline(parseInline(h[2]!)) }] : (toDoc(s, true).content ?? []);
  });
  return { type: "doc", content };
}
