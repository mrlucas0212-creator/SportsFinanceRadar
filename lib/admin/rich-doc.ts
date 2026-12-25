import { parseBlock, parseInline, splitBlocks, writeBlock, writeInline, type Figure, type Run } from "../rich.ts";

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
    return writeBlock({ type: "p", runs: runs(n) });
  }).filter((s) => s.trim()).join("\n\n");
}
