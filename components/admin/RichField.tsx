"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Extension, mergeAttributes, Node, textblockTypeInputRule } from "@tiptap/core";
import { Bold } from "@tiptap/extension-bold";
import { Document } from "@tiptap/extension-document";
import { Italic } from "@tiptap/extension-italic";
import { Link } from "@tiptap/extension-link";
import { BulletList, ListItem, ListKeymap, OrderedList } from "@tiptap/extension-list";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { Slice, type Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type Editor as Tiptap, type NodeViewProps } from "@tiptap/react";
import { ChartView, PageView, PhotoView, QuoteView, TableView, type FactRow } from "@/components/Rich";
import { ChartPanel, field, ImagePanel, PagePanel, Pick, plain, QuotePanel, small, TablePanel, tieable, VideoPanel, type RichTools } from "@/components/admin/insert";
import { compareTable, flagsOf, type Flag } from "@/lib/admin/inline-check";
import { fromDoc, pasteDoc, splitDoc, toDoc, type Doc } from "@/lib/admin/rich-doc";
import type { LinkTarget } from "@/lib/admin/weave";
import { canTie, chartRows, parseBlock, safeHref, tidyTable, TONES, writeBlock, writeInline, youtubeId, type Figure, type Tone } from "@/lib/rich";

/**
 * Ô soạn có định dạng. Người viết thấy chữ đậm, liên kết, con số và hình đúng như sẽ hiện; bài vẫn lưu là chuỗi chữ theo `lib/rich.ts`.
 * Chỉ có những dạng bộ ký hiệu đó biết: dán từ Word hay trang web thì phông, màu, cỡ chữ tự rụng.
 * Gõ "/" để chèn: khối, con số trong bảng dữ kiện, hay liên kết tới một trang. Số chưa có trong bảng và cụm bị cấm được gạch chân ngay trong câu.
 */
export type Part = { heading: string; text: string };
type Props = {
  value: string; onChange: (value: string) => void; label: string; facts: readonly FactRow[]; lang: "vi" | "en"; disabled: boolean; tools: RichTools; /** Có danh sách và hình; tắt thì chỉ một đoạn chữ. */ blocks: boolean; spot?: string;
  /** Thêm một dòng vào bảng dữ kiện từ con số đang gạch chân. */ onFact: (fact: FactRow) => void;
  /** Phần chữ tách ra thành các phần mới của bài, đứng ngay sau phần này. */ onSplit?: (parts: Part[]) => void;
  /** Hai đội của trận, theo cách bảng dữ kiện gọi. */ pair?: readonly [string, string] | null;
};

type Shared = { facts: readonly FactRow[]; lang: "vi" | "en"; tools: RichTools; disabled: boolean; edit: (at: number, figure: Figure) => void };
const Ctx = createContext<Shared | null>(null);

function FactChip({ node }: NodeViewProps) {
  const { facts } = useContext(Ctx)!, label = String(node.attrs.label), value = facts.find((f) => f.label.trim() === label)?.value.trim();
  return (
    <NodeViewWrapper as="span" data-chip title={value ? `${label}: lấy từ bảng dữ kiện` : `"${label}" không còn trong bảng dữ kiện`}
      className={`rounded px-1 tabular-nums ${value ? "bg-neutral-200" : "bg-red-100 font-semibold text-red-700"}`}>{value || "mất số"}</NodeViewWrapper>
  );
}

const NAMES: Record<Figure["kind"], string> = { chart: "Biểu đồ", indicator: "Chỉ số", image: "Ảnh", quote: "Trích dẫn", video: "Video", page: "Thẻ trang", table: "Bảng" };
function FigureBox({ editor, node, getPos, deleteNode, selected }: NodeViewProps) {
  const { facts, lang, tools, disabled, edit } = useContext(Ctx)!, f = node.attrs.figure as Figure;
  const problem = f.kind === "chart" ? chartRows(f.facts, facts, lang) : null;
  const move = (step: -1 | 1) => { const at = getPos(); if (at !== undefined) { editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at))); moveBlock(editor.view, step); } };
  return (
    <NodeViewWrapper data-figure-box contentEditable={false} className={`my-3 rounded-xl border p-3 ${selected ? "border-neutral-900" : "border-neutral-200"}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span data-drag-handle className="min-w-0 flex-1 cursor-grab font-semibold">{NAMES[f.kind]}{f.kind === "indicator" && `: ${tools.indicators.find((i) => i.slug === f.slug)?.name ?? f.slug}`}{f.kind === "video" && `: ${f.title}`}</span>
        {!disabled && <>
          <button type="button" className={small} aria-label={`Đưa ${NAMES[f.kind].toLowerCase()} lên`} onClick={() => move(-1)}>↑</button>
          <button type="button" className={small} aria-label={`Đưa ${NAMES[f.kind].toLowerCase()} xuống`} onClick={() => move(1)}>↓</button>
          {f.kind !== "indicator" && <button type="button" className={small} onClick={() => { const at = getPos(); if (at !== undefined) edit(at, f); }}>Sửa</button>}
          <button type="button" className={small} onClick={() => deleteNode()}>Bỏ</button>
        </>}
      </div>
      {/* Liên kết trong hình không được đưa người viết rời khỏi biểu mẫu. */}
      <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) { e.preventDefault(); e.stopPropagation(); } }}>
        {f.kind === "indicator" && <p className="mt-1 text-sm text-neutral-600">Đường diễn biến lấy thẳng từ trang chỉ số, tự cập nhật. Bấm Xem trước để thấy hình.</p>}
        {f.kind === "chart" && (problem && "problem" in problem ? <p className="mt-1 text-sm font-semibold text-red-700">{problem.problem}</p> : <ChartView figure={f} facts={facts} locale={lang} />)}
        {f.kind === "image" && <PhotoView figure={f} base={tools.imageBase} locale={lang} />}
        {f.kind === "quote" && <QuoteView figure={f} locale={lang} />}
        {f.kind === "page" && <PageView figure={f} locale={lang} />}
        {f.kind === "table" && <>{f.title.length < 10 && <p className="mt-1 text-sm font-semibold text-red-700">Bảng chưa có tiêu đề. Bấm Sửa để đặt.</p>}<TableView figure={f} facts={facts} /></>}
        {f.kind === "video" && <p className="mt-1 text-sm text-neutral-600">youtube.com/watch?v={f.id}</p>}
      </div>
    </NodeViewWrapper>
  );
}

/** Đổi chỗ khối đang đứng với khối liền trên hoặc dưới. */
function moveBlock(view: EditorView, step: -1 | 1): boolean {
  const { doc, selection, tr } = view.state, i = selection.$from.index(0), j = i + step;
  if (j < 0 || j >= doc.childCount || i >= doc.childCount) return false;
  let start = 0;
  for (let k = 0; k < i; k += 1) start += doc.child(k).nodeSize;
  const node = doc.child(i), shift = step < 0 ? -doc.child(j).nodeSize : doc.child(j).nodeSize;
  tr.delete(start, start + node.nodeSize).insert(start + shift, node);
  tr.setSelection(selection instanceof NodeSelection ? NodeSelection.create(tr.doc, selection.from + shift) : TextSelection.create(tr.doc, selection.anchor + shift, Math.min(selection.head + shift, tr.doc.content.size)));
  view.dispatch(tr.scrollIntoView());
  return true;
}

const Fact = Node.create({
  name: "fact", group: "inline", inline: true, atom: true, selectable: true,
  addAttributes: () => ({ label: { default: "", parseHTML: (el) => el.getAttribute("data-fact") ?? "", renderHTML: (a) => ({ "data-fact": a.label }) } }),
  parseHTML: () => [{ tag: "span[data-fact]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(FactChip, { as: "span" }),
});
/** Bảng trong trang web, Word, Excel: đọc từng ô thành chữ. Bảng quá cỡ hay chỉ để dàn trang thì trả null, chữ vẫn được dán như thường. */
function tableOf(el: HTMLElement): Figure | null {
  const rows = [...(el as HTMLTableElement).rows].map((r) => [...r.cells].map((c) => writeInline([{ text: (c.textContent ?? "").replace(/\s+/g, " ").trim() }]))).filter((r) => r.some(Boolean));
  const read = tidyTable(rows);
  return read && { kind: "table", title: (el as HTMLTableElement).caption?.textContent?.trim() ?? "", ...read };
}
const readFigureEl = (el: HTMLElement): Figure | null => {
  if (el.tagName === "TABLE") return tableOf(el);
  // Chép hình từ phần này sang phần khác: đọc lại qua đúng bộ đọc của bài, nên HTML lạ không tạo được hình.
  const b = parseBlock(el.getAttribute("data-figure") ?? "");
  return b.type === "figure" ? b.figure : null;
};
const FigureNode = Node.create({
  name: "figure", group: "block", atom: true, selectable: true, draggable: true,
  addAttributes: () => ({ figure: { default: null, parseHTML: readFigureEl, renderHTML: (a) => ({ "data-figure": a.figure ? writeBlock({ type: "figure", figure: a.figure as Figure }) : "" }) } }),
  parseHTML: () => ["div[data-figure]", "table"].map((tag) => ({ tag, getAttrs: (el: HTMLElement) => (readFigureEl(el) ? null : false) })),
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(FigureBox),
});
/** Bậc 3 là tiêu đề nhỏ trong phần. Bậc 2 chỉ xuất hiện lúc dán, để biết chỗ cắt thành phần mới; không bao giờ nằm lại trong ô. */
const Heading = Node.create({
  name: "heading", group: "block", content: "inline*", defining: true,
  addAttributes: () => ({ level: { default: 3, rendered: false } }),
  parseHTML: () => [1, 2, 3, 4, 5, 6].map((n) => ({ tag: `h${n}`, attrs: { level: n <= 2 ? 2 : 3 } })),
  renderHTML: ({ node, HTMLAttributes }) => [`h${node.attrs.level}`, HTMLAttributes, 0],
  addInputRules() { return [textblockTypeInputRule({ find: /^###\s$/, type: this.type, getAttributes: { level: 3 } })]; },
});
const Note = Node.create({
  name: "note", group: "block", content: "inline*", defining: true,
  addAttributes: () => ({ tone: { default: "key", parseHTML: (el) => { const t = el.getAttribute("data-note") ?? ""; return t in TONES ? t : "key"; }, renderHTML: (a) => ({ "data-note": a.tone, "data-label": TONES[a.tone as Tone].vi }) } }),
  parseHTML: () => [{ tag: "div[data-note]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", HTMLAttributes, 0],
});

/** Gạch chân lỗi ngay trong câu. Bộ tìm lỗi thay được từ ngoài, vì nó phụ thuộc bảng dữ kiện. */
type Find = (text: string) => Flag[];
type Flags = { find: Find; list: Flag[]; shown: DecorationSet };
const FLAGS = new PluginKey<Flags>("flags");
function flagDoc(doc: PmNode, find: Find): Flags {
  const list: Flag[] = [];
  // Mỗi con số đã gắn chiếm đúng một vị trí, nên thay bằng một ký tự giữ chỗ là vị trí chữ khớp với vị trí trong tài liệu.
  doc.descendants((n, at) => { if (!n.isTextblock) return true; for (const f of find(n.textBetween(0, n.content.size, undefined, "\uFFFC"))) list.push({ ...f, from: at + 1 + f.from, to: at + 1 + f.to }); return false; });
  return { find, list, shown: DecorationSet.create(doc, list.map((f) => Decoration.inline(f.from, f.to, { "data-flag": f.kind, title: f.message }))) };
}
const Flagging = Extension.create({
  name: "flags",
  addProseMirrorPlugins: () => [new Plugin<Flags>({
    key: FLAGS,
    state: { init: (_, s) => flagDoc(s.doc, () => []), apply: (tr, old) => { const next = tr.getMeta(FLAGS) as Find | undefined; return next || tr.docChanged ? flagDoc(tr.doc, next ?? old.find) : old; } },
    props: { decorations: (s) => FLAGS.getState(s)?.shown },
  })],
});

const SafeLink = Link.configure({ openOnClick: false, autolink: false, linkOnPaste: true, isAllowedUri: (url) => safeHref(url) !== null, HTMLAttributes: { target: null, rel: null, class: "font-semibold text-accent underline underline-offset-4" } });
const BASE = [Paragraph, Text, UndoRedo, Fact, Flagging];
const LINE = [Document.extend({ content: "paragraph" }), ...BASE];
const FULL = [Document, ...BASE, Bold, Italic, SafeLink, BulletList.configure({ HTMLAttributes: { class: "list-disc pl-6" } }), OrderedList.configure({ HTMLAttributes: { class: "list-decimal pl-6" } }), ListItem.extend({ content: "paragraph" }), ListKeymap, FigureNode, Heading, Note];

type Of<K extends Figure["kind"]> = Extract<Figure, { kind: K }>;
type Panel = { kind: "insert" } | { kind: "link" } | { kind: "fact" } | { kind: "indicator" } | { kind: "chart"; at: number | null; figure: Of<"chart"> }
  | { kind: "image"; at: number | null; figure: Of<"image"> | null; file?: File } | { kind: "quote"; at: number | null; figure: Of<"quote"> | null } | { kind: "video"; at: number | null; figure: Of<"video"> | null; url?: string }
  | { kind: "page"; at: number | null; figure: Of<"page"> | null } | { kind: "table"; at: number | null; figure: Of<"table"> | null };
type Spot = { left: number; top: number } | { left: number; bottom: number };
type Slash = { q: string; from: number; to: number; i: number; spot: Spot };
type Command = { key: string; text: string; also: string; hint: string; run: () => void };

const POPUP = 320;
/** Chỗ đặt bảng nổi cạnh con trỏ, tính trong khung của ô soạn; sát đáy màn hình thì bật lên trên. */
function spotOf(view: EditorView, pos: number, height: number): Spot {
  const c = view.coordsAtPos(pos), box = view.dom.closest("[data-rich]")!.getBoundingClientRect(), left = Math.max(0, Math.min(c.left - box.left, box.width - POPUP));
  return c.bottom + height > window.innerHeight - 80 && c.top > height ? { left, bottom: box.bottom - c.top + 4 } : { left, top: c.bottom - box.top + 4 };
}
/** Chữ "/…" ngay trước con trỏ, ở đầu đoạn hoặc sau khoảng trắng. "và/hoặc", "17/5" không phải lệnh. */
function slashAt(view: EditorView): Omit<Slash, "i"> | null {
  const { selection: s } = view.state;
  if (!s.empty || !s.$from.parent.isTextblock || !view.hasFocus()) return null;
  const m = s.$from.parent.textBetween(0, s.$from.parentOffset, undefined, "\uFFFC").match(/(?:^|[\s(])\/((?:[\p{L}\p{N}][^/\n]{0,30})?)$/u);
  if (!m) return null;
  const from = s.from - m[1]!.length - 1;
  return { q: m[1]!, from, to: s.from, spot: spotOf(view, from, 340) };
}
const picture = (list: DataTransfer | null) => [...(list?.files ?? [])].find((f) => f.type.startsWith("image/"));

type Split = ((parts: Part[]) => void) | undefined;
/** Dán hay chèn xong mà có tiêu đề lớn: giữ phần chữ phía trước, phần còn lại thành các phần mới. */
function settle(view: EditorView, tr: Transaction, split: Split): void {
  const cut = split ? splitDoc(tr.doc.toJSON() as Doc) : null;
  if (!cut || !split) return view.dispatch(tr.scrollIntoView());
  const { doc, schema } = view.state;
  view.dispatch(view.state.tr.replaceWith(0, doc.content.size, schema.nodeFromJSON(toDoc(cut.before, true)).content));
  split(cut.parts);
}
function cutHere(view: EditorView, split: Split): void {
  const { $from } = view.state.selection, empty = $from.depth === 1 && $from.parent.content.size === 0, end = $from.depth > 0 ? $from.after(1) : $from.pos;
  settle(view, view.state.tr.replaceWith(empty ? $from.before(1) : end, end, view.state.schema.nodes.heading!.create({ level: 2 })), split);
}

export default function RichField({ value, onChange, label, facts, lang, disabled, tools, blocks, spot, onFact, onSplit, pair = null }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [slash, setSlash] = useState<Slash | null>(null), [fix, setFix] = useState<{ flag: Flag; found: string; spot: Spot } | null>(null);
  const last = useRef(value), now = useRef<{ onChange: Props["onChange"]; onSplit: Split; keys: (e: KeyboardEvent) => boolean }>({ onChange, onSplit, keys: () => false });
  const hushed = useRef(-1); // chỗ người viết đã bấm Esc: không mở lại bảng lệnh ở đó

  const editor = useEditor({
    extensions: blocks ? FULL : LINE, content: toDoc(value, blocks), editable: !disabled, immediatelyRender: false,
    editorProps: {
      // Chừa chỗ cho thanh nút ở mép trên và thanh lưu ở mép dưới, để dòng đang gõ không bị che.
      scrollMargin: { top: 72, bottom: 112, left: 0, right: 0 }, scrollThreshold: { top: 72, bottom: 112, left: 0, right: 0 },
      attributes: { role: "textbox", "aria-label": label, "aria-multiline": "true", lang, "data-hint": blocks ? "Viết ở đây, hoặc gõ / để chèn khối, con số, liên kết" : "Gõ / để đặt con số từ bảng dữ kiện", class: `rich ${blocks ? "min-h-32" : "min-h-20"} relative px-3 py-2 text-base leading-relaxed outline-none` },
      handleKeyDown: (view, e) => {
        if (now.current.keys(e)) return true;
        if (!blocks) return false;
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) return moveBlock(view, e.key === "ArrowUp" ? -1 : 1);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPanel({ kind: "link" }); return true; }
        // "## " ở đầu đoạn: cắt thành phần mới từ đây.
        const { $from, empty } = view.state.selection;
        if (e.key === " " && empty && now.current.onSplit && $from.depth === 1 && $from.parent.textContent === "##" && $from.parentOffset === 2) { e.preventDefault(); view.dispatch(view.state.tr.delete($from.start(), $from.pos)); cutHere(view, now.current.onSplit); return true; }
        return false;
      },
      handlePaste: (view, e, slice) => {
        if (!blocks) return false;
        const text = e.clipboardData?.getData("text/plain") ?? "", file = picture(e.clipboardData), html = e.clipboardData?.getData("text/html");
        // Excel và Word luôn kèm một tấm ảnh chụp vùng chép: có chữ thì lấy chữ, không lấy ảnh.
        if (file && !text.trim()) { setPanel({ kind: "image", at: null, figure: null, file }); return true; }
        if (youtubeId(text) && !/\s/.test(text.trim()) && view.state.selection.$from.parent.content.size === 0) { setPanel({ kind: "video", at: null, figure: null, url: text.trim() }); return true; }
        const doc = html ? null : pasteDoc(text);
        const content = doc ? view.state.schema.nodeFromJSON(doc).content : slice.content;
        let big = false;
        content.descendants((n) => { if (n.type.name === "heading" && n.attrs.level === 2) big = true; return !big; });
        if (!doc && !big) return false;
        settle(view, view.state.tr.replaceSelection(big ? new Slice(content, 0, 0) : content.childCount === 1 && content.firstChild!.type.name === "paragraph" ? new Slice(content, 1, 1) : new Slice(content, 0, 0)), now.current.onSplit);
        return true;
      },
      handleDrop: (view, e, _slice, moved) => {
        const file = blocks && !moved ? picture(e.dataTransfer) : undefined;
        if (!file) return false;
        const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
        if (at) view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(at.pos))));
        setPanel({ kind: "image", at: null, figure: null, file });
        return true;
      },
      handleClick: (view, pos) => {
        const flag = view.editable ? FLAGS.getState(view.state)?.list.find((f) => pos >= f.from && pos <= f.to) : undefined;
        setFix(flag ? { flag, found: view.state.doc.textBetween(flag.from, flag.to), spot: spotOf(view, flag.from, 180) } : null);
        return false;
      },
    },
    onUpdate: ({ editor: e }) => { last.current = fromDoc(e.getJSON() as Doc, blocks); setFix(null); now.current.onChange(last.current); },
    onTransaction: ({ editor: e }) => {
      e.view.dom.toggleAttribute("data-empty", e.isEmpty);
      const s = slashAt(e.view);
      if (!s) hushed.current = -1;
      setSlash((old) => (!s || s.from === hushed.current ? null : old && old.q === s.q && old.from === s.from ? old : { ...s, i: 0 }));
    },
    onCreate: ({ editor: e }) => { e.view.dom.toggleAttribute("data-empty", e.isEmpty); },
    onBlur: () => setSlash(null),
  });
  // Chữ đổi từ bên ngoài (khôi phục bản cũ, bấm gợi ý, đổi tên dữ kiện) thì nạp lại; chữ do chính ô này gửi lên thì thôi, để con trỏ không nhảy.
  useEffect(() => {
    if (!editor || value === last.current) return;
    last.current = value;
    editor.commands.setContent(toDoc(value, blocks), { emitUpdate: false });
  }, [editor, value, blocks]);
  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);
  // Bảng dữ kiện đổi thì tìm lại lỗi: thêm dòng xong là gạch chân mất ngay.
  const known = JSON.stringify(facts.map((f) => ({ label: f.label.trim(), value: f.value.trim(), live: Boolean(f.live) })));
  useEffect(() => {
    if (!editor) return;
    const rows = JSON.parse(known) as { label: string; value: string; live: boolean }[];
    editor.view.dispatch(editor.state.tr.setMeta(FLAGS, (text: string) => flagsOf(text, rows, lang)).setMeta("addToHistory", false));
  }, [editor, known, lang]);

  const close = () => { setPanel(null); editor?.commands.focus(); };
  const put = (at: number | null, figure: Figure) => {
    if (!editor) return;
    if (at !== null && editor.state.doc.nodeAt(at)?.type.name === "figure") editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { figure }));
    else {
      // Đặt hình sau khối đang đứng, không cắt đôi câu; kèm một đoạn trống nếu hình nằm cuối, để còn chỗ gõ tiếp.
      const { $to } = editor.state.selection, after = $to.depth > 0 ? $to.after(1) : editor.state.selection.to;
      const empty = $to.depth === 1 && $to.parent.content.size === 0; // đang ở dòng trống: hình thay luôn dòng đó
      editor.chain().insertContentAt(empty ? { from: $to.before(1), to: after } : after, [{ type: "figure", attrs: { figure } }, ...(after >= editor.state.doc.content.size ? [{ type: "paragraph" }] : [])]).run();
    }
    close();
  };
  const edit = (at: number, f: Figure) => { if (f.kind !== "indicator") setPanel({ kind: f.kind, at, figure: f } as Panel); };

  const e = editor, usable = tieable(facts), versus = blocks ? compareTable(facts, pair, lang) : null;
  const block = (key: string, text: string, hint: string, also: string, run: () => void): Command => ({ key, text, hint, also, run });
  const commands: Command[] = !e || !blocks ? [] : [
    block("h3", "Tiêu đề nhỏ", "Trong phần này", "h3 heading", () => e.chain().focus().setNode("heading", { level: 3 }).run()),
    block("ul", "Danh sách chấm", "Các ý ngang hàng", "bullet list", () => e.chain().focus().toggleBulletList().run()),
    block("ol", "Danh sách số", "Các bước, thứ hạng", "ordered list", () => e.chain().focus().toggleOrderedList().run()),
    ...(onSplit ? [block("part", "Phần mới từ đây", "Cắt bài, có tiêu đề riêng", "h2 tieu de lon section", () => cutHere(e.view, onSplit))] : []),
    ...(Object.keys(TONES) as Tone[]).map((t) => block(`note-${t}`, `Hộp ghi chú: ${TONES[t].vi}`, { key: "Ý người đọc phải nhớ", caution: "Giới hạn, điều dễ hiểu nhầm", how: "Giải thích một con số" }[t], "note callout hop ghi chu", () => e.chain().focus().setNode("note", { tone: t }).run())),
    ...(versus ? [block("versus", "Bảng so sánh hai đội", `${versus.rows.length} hàng, dựng sẵn từ bảng dữ kiện`, "table doi dau", () => put(null, versus))] : []),
    block("table", "Bảng", "Gõ tay hoặc dán từ Excel", "table excel", () => setPanel({ kind: "table", at: null, figure: null })),
    ...(usable.length >= 2 ? [block("chart", "Biểu đồ", "Vẽ từ bảng dữ kiện", "chart cot", () => setPanel({ kind: "chart", at: null, figure: { kind: "chart", title: "", facts: [] } }))] : []),
    ...(tools.indicators.length > 0 ? [block("indicator", "Chỉ số tài chính", "Đường diễn biến, tự cập nhật", "indicator lam phat ty gia", () => setPanel({ kind: "indicator" }))] : []),
    block("image", "Ảnh", "Tải lên, kéo thả hoặc dùng lại", "image photo hinh", () => setPanel({ kind: "image", at: null, figure: null })),
    block("quote", "Trích dẫn có nguồn", "Lời nói nguyên văn", "quote blockquote", () => setPanel({ kind: "quote", at: null, figure: null })),
    block("page", "Thẻ dẫn tới trang", "Mời đọc tiếp, xem công cụ", "cta moi dung cong cu link", () => setPanel({ kind: "page", at: null, figure: null })),
    block("video", "Video YouTube", "Chỉ tải khi người đọc bấm", "youtube video", () => setPanel({ kind: "video", at: null, figure: null })),
  ];
  const q = plain(slash?.q.trim() ?? "");
  const exact = (c: Command) => (q.length > 1 && plain(c.text) === q ? 0 : 1);
  const found: Command[] = !slash || !e ? [] : [
    // Khớp ngay đầu tên đứng trước, rồi khớp giữa tên, cuối cùng là khớp từ khoá phụ.
    ...commands.map((c) => ({ c, rank: plain(c.text).startsWith(q) ? 0 : plain(c.text).includes(q) ? 1 : c.also.includes(q) ? 2 : 3 })).filter((x) => x.rank < 3).sort((a, b) => a.rank - b.rank).map((x) => x.c),
    ...(blocks && q.length < 2 ? [] : usable.filter((f) => plain(f.text).includes(q)).slice(0, blocks ? 5 : 8)).map((f) => ({ key: `f:${f.key}`, text: f.text, also: "", hint: f.side, run: () => { e.chain().focus().insertContent({ type: "fact", attrs: { label: f.key } }).run(); } })),
    ...(blocks && q.length >= 2 ? tools.targets.filter((t) => [...t.phrases, ...(t.also ?? [])].some((p) => plain(p).includes(q))).slice(0, 5) : []).map((t) => ({ key: `l:${t.href}`, text: t.phrases[0]!, also: "", hint: `Liên kết, ${t.what}`, run: () => { e.chain().focus().insertContent([{ type: "text", text: t.phrases[0]!, marks: [{ type: "link", attrs: { href: t.href } }] }]).unsetMark("link").run(); } })),
  ].sort((a, b) => exact(a) - exact(b)); // gõ đúng tên thì mục đó lên đầu
  const active = slash ? Math.min(slash.i, found.length - 1) : -1;
  const choose = (c: Command) => { if (!e || !slash) return; e.chain().focus().deleteRange({ from: slash.from, to: slash.to }).run(); setSlash(null); c.run(); };
  useEffect(() => {
    now.current = { onChange, onSplit, keys: (k) => {
      if (!slash || found.length === 0 || k.isComposing) return false;
      if (k.key === "ArrowDown" || k.key === "ArrowUp") setSlash({ ...slash, i: (active + (k.key === "ArrowDown" ? 1 : found.length - 1)) % found.length });
      else if (k.key === "Enter" || k.key === "Tab") choose(found[active]!);
      else if (k.key === "Escape") { hushed.current = slash.from; setSlash(null); }
      else return false;
      k.preventDefault();
      return true;
    } };
  });

  if (!editor) return <div className={`rounded-lg border border-neutral-300 ${blocks ? "min-h-44" : "min-h-32"}`} />;
  const figurePanel = panel && "at" in panel ? { key: panel.at ?? "new", close } : null;
  return (
    <Ctx value={{ facts, lang, tools, disabled, edit }}>
      <div data-rich data-o={spot} className="relative scroll-mt-4 rounded-lg border border-neutral-300 bg-white font-normal focus-within:border-neutral-900">
        {/* Thanh nút và bảng con bám mép trên khi cuộn: phần dài vẫn bấm được ngay chỗ đang gõ. */}
        {!disabled && (
          <div className="sticky top-0 z-10 rounded-t-lg bg-white">
            <Toolbar editor={editor} blocks={blocks} panel={panel} open={setPanel} usable={usable.length} />
            {panel && (
              // Phím Enter trong bảng con không được gửi cả biểu mẫu.
              <div className="max-h-[70dvh] overflow-y-auto border-b border-neutral-200 p-3" onKeyDown={(k) => { if (k.key === "Escape") { k.stopPropagation(); close(); } if (k.key === "Enter" && (k.target as HTMLElement).tagName === "INPUT") k.preventDefault(); }}>
                {panel.kind === "insert" && <Pick title="Chèn gì?" list={commands.map((c) => ({ key: c.key, text: c.text, note: c.hint }))} empty="" pick={(k) => { setPanel(null); commands.find((c) => c.key === k)?.run(); }} close={close} />}
                {panel.kind === "link" && <LinkPanel editor={editor} targets={tools.targets} close={close} />}
                {panel.kind === "fact" && <Pick title="Con số nào trong bảng dữ kiện?" list={usable} empty="Bảng dữ kiện chưa có dòng nào." pick={(l) => { editor.chain().focus().insertContent({ type: "fact", attrs: { label: l } }).run(); setPanel(null); }} close={close} />}
                {panel.kind === "indicator" && <Pick title="Chỉ số tài chính" list={tools.indicators.map((i) => ({ key: i.slug, text: i.name }))} empty="Trang chưa có chỉ số nào." pick={(slug) => put(null, { kind: "indicator", slug })} close={close} />}
                {panel.kind === "chart" && <ChartPanel {...figurePanel!} key={figurePanel!.key} facts={facts} lang={lang} start={panel.figure} done={(f) => put(panel.at, f)} />}
                {panel.kind === "image" && <ImagePanel key={figurePanel!.key} close={close} tools={tools} start={panel.figure} dropped={panel.file} done={(f) => put(panel.at, f)} />}
                {panel.kind === "quote" && <QuotePanel key={figurePanel!.key} close={close} start={panel.figure} done={(f) => put(panel.at, f)} />}
                {panel.kind === "video" && <VideoPanel key={figurePanel!.key} close={close} start={panel.figure} url={panel.url} done={(f) => put(panel.at, f)} />}
                {panel.kind === "page" && <PagePanel key={figurePanel!.key} close={close} targets={tools.targets} start={panel.figure} done={(f) => put(panel.at, f)} />}
                {panel.kind === "table" && <TablePanel key={figurePanel!.key} close={close} facts={facts} start={panel.figure} done={(f) => put(panel.at, f)} />}
              </div>
            )}
          </div>
        )}
        <EditorContent editor={editor} />
        {slash && found.length > 0 && !disabled && (
          <ul role="listbox" aria-label="Chèn" style={slash.spot} className="absolute z-20 max-h-80 w-80 max-w-full overflow-y-auto overscroll-contain rounded-xl border border-neutral-300 bg-white p-1 shadow-lg">
            {found.map((c, i) => (
              <li key={c.key} role="option" aria-selected={i === active} ref={i === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                onMouseDown={(m) => { m.preventDefault(); choose(c); }} className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1 text-sm sm:min-h-9 ${i === active ? "bg-neutral-200" : "hover:bg-neutral-100"}`}>
                <span className="min-w-0 font-semibold">{c.text}</span><span className="max-w-[50%] shrink-0 text-right text-xs text-neutral-600 tabular-nums">{c.hint}</span>
              </li>
            ))}
          </ul>
        )}
        {fix && !disabled && <Fix key={`${fix.flag.from}-${fix.found}`} {...fix} facts={facts} close={() => { setFix(null); editor.commands.focus(); }}
          tie={(l, fresh) => { if (fresh) onFact(fresh); editor.chain().focus().insertContentAt({ from: fix.flag.from, to: fix.flag.to }, { type: "fact", attrs: { label: l } }).run(); }}
          swap={(text) => { editor.chain().focus().insertContentAt({ from: fix.flag.from, to: fix.flag.to }, text).run(); }} drop={() => {
            // Bỏ luôn dấu cách phía trước, để không còn hai dấu cách liền nhau.
            const { from, to } = fix.flag, at = editor.state.doc.resolve(from), lead = at.parentOffset > 0 && editor.state.doc.textBetween(from - 1, from) === " " ? 1 : 0;
            editor.chain().focus().deleteRange({ from: from - lead, to }).run();
          }} />}
      </div>
    </Ctx>
  );
}

/** Bảng nhỏ hiện khi bấm vào chỗ gạch chân: nói lỗi gì và sửa ngay tại chỗ. */
function Fix({ flag, found, spot, facts, close, tie, swap, drop }: { flag: Flag; found: string; spot: Spot; facts: readonly FactRow[]; close: () => void; tie: (label: string, fresh?: FactRow) => void; swap: (text: string) => void; drop: () => void }) {
  const [name, setName] = useState(""), label = name.trim(), taken = facts.find((f) => f.label.trim() === label), live = facts.filter((f) => f.live && f.value.trim() === found.trim() && canTie(f.label));
  const add = () => { if (canTie(label) && !taken) tie(label, { label, value: found.trim() }); };
  return (
    <div role="dialog" aria-label="Sửa lỗi trong câu" style={spot} className="absolute z-20 w-80 max-w-full space-y-2 rounded-xl border border-neutral-300 bg-white p-3 text-sm shadow-lg" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <p><strong>{found}</strong>: {flag.message}</p>
      {flag.kind === "number" ? (
        <>
          {live.map((f) => <button key={f.label} type="button" className={small} onClick={() => tie(f.label.trim())}>Gắn với “{f.label.trim()}”</button>)}
          <label className="block font-semibold">Số này là gì?<input className={field} value={name} placeholder="Ví dụ: Số trận thắng của Arsenal" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /></label>
          {taken && <p className="text-neutral-600">Bảng đã có dòng này, giá trị {taken.value}. <button type="button" className="font-semibold underline" onClick={() => tie(label)}>Dùng {taken.value}</button></p>}
          <div className="flex flex-wrap gap-2"><button type="button" className={small} disabled={!canTie(label) || !!taken} onClick={add}>Thêm vào bảng và gắn</button><button type="button" className={small} onClick={close}>Để sau</button></div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">{flag.kind === "name" ? <button type="button" className={small} onClick={() => swap("Radar AI")}>Đổi thành Radar AI</button> : <button type="button" className={small} onClick={drop}>Bỏ cụm này</button>}<button type="button" className={small} onClick={close}>Để sau</button></div>
      )}
    </div>
  );
}

function Toolbar({ editor, blocks, panel, open, usable }: { editor: Tiptap; blocks: boolean; panel: Panel | null; open: (p: Panel | null) => void; usable: number }) {
  const on = useEditorState({ editor, selector: ({ editor: e }) => ({ bold: e.isActive("bold"), italic: e.isActive("italic"), link: e.isActive("link"), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), h3: e.isActive("heading"), undo: e.can().undo(), redo: e.can().redo() }) });
  const button = (name: string, face: ReactNode, active: boolean, act: () => void, off = false) => (
    <button key={name} type="button" title={name} aria-label={name} aria-pressed={active} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={act} className={`min-h-11 min-w-9 shrink-0 rounded px-2 text-sm font-semibold disabled:opacity-40 sm:min-h-8 sm:min-w-8 ${active ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}>{face}</button>
  );
  const toggle = (p: Panel) => open(panel?.kind === p.kind ? null : p);
  return (
    <div role="toolbar" aria-label="Định dạng" className="flex items-center gap-0.5 overflow-x-auto border-b border-neutral-200 p-1 [scrollbar-width:none]">
      {blocks && button("Chèn", "+ Chèn", panel?.kind === "insert", () => toggle({ kind: "insert" }))}
      {button("Số từ bảng dữ kiện", "Số", panel?.kind === "fact", () => toggle({ kind: "fact" }), usable === 0)}
      {blocks && button("Liên kết (Ctrl K)", "Liên kết", on.link || panel?.kind === "link", () => toggle({ kind: "link" }))}
      {blocks && button("Chữ đậm (Ctrl B)", <strong>B</strong>, on.bold, () => editor.chain().focus().toggleBold().run())}
      {blocks && button("Chữ nghiêng (Ctrl I)", <em className="font-serif">I</em>, on.italic, () => editor.chain().focus().toggleItalic().run())}
      {blocks && button("Tiêu đề nhỏ", "H", on.h3, () => editor.chain().focus().toggleNode("heading", "paragraph", { level: 3 }).run())}
      {blocks && button("Danh sách chấm", "•—", on.ul, () => editor.chain().focus().toggleBulletList().run())}
      {blocks && button("Danh sách số", "1.", on.ol, () => editor.chain().focus().toggleOrderedList().run())}
      {button("Hoàn tác (Ctrl Z)", "↶", false, () => editor.chain().focus().undo().run(), !on.undo)}
      {button("Làm lại (Ctrl Shift Z)", "↷", false, () => editor.chain().focus().redo().run(), !on.redo)}
    </div>
  );
}

function LinkPanel({ editor, targets, close }: { editor: Tiptap; targets: LinkTarget[]; close: () => void }) {
  const now = String(editor.getAttributes("link").href ?? "");
  const [url, setUrl] = useState(now);
  const href = safeHref(url), hits = url.trim().length < 2 || href ? [] : targets.filter((t) => [...t.phrases, ...(t.also ?? [])].some((p) => plain(p).includes(plain(url.trim())))).slice(0, 12);
  function apply(to: string, words: string) {
    const chain = editor.chain().focus();
    // Không bôi đen chữ nào thì chèn luôn tên của trang đích làm chữ liên kết.
    if (editor.state.selection.empty && !now) chain.insertContent({ type: "text", text: words, marks: [{ type: "link", attrs: { href: to } }] }).run();
    else chain.extendMarkRange("link").setLink({ href: to }).run();
    close();
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <input autoFocus aria-label="Tìm trang hoặc dán đường dẫn" placeholder="Tên đội, thuật ngữ, bài… hoặc https://…" className={`${field} min-w-0 flex-1 basis-60`} value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && href) apply(href, href); }} />
        <button type="button" className={small} disabled={!href} onClick={() => apply(href!, href!)}>Gắn</button>
        {now && <button type="button" className={small} onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); close(); }}>Bỏ liên kết</button>}
        <button type="button" className={small} onClick={close}>Đóng</button>
      </div>
      {hits.length > 0 && <ul className="mt-2 max-h-56 overflow-y-auto">{hits.map((t) => <li key={t.href}><button type="button" className="min-h-11 w-full rounded px-2 py-1 text-left text-sm hover:bg-neutral-100 sm:min-h-8" onClick={() => apply(t.href, t.phrases[0]!)}><strong>{t.phrases[0]}</strong> <span className="text-neutral-600">{t.what}</span></button></li>)}</ul>}
      {url.trim().length > 1 && !href && hits.length === 0 && <p className="mt-2 text-sm text-neutral-600">Không có trang nào khớp. Đường dẫn ngoài phải mở bằng https://</p>}
    </div>
  );
}
