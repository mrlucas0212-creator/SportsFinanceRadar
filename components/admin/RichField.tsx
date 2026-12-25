"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { mergeAttributes, Node } from "@tiptap/core";
import { Bold } from "@tiptap/extension-bold";
import { Document } from "@tiptap/extension-document";
import { Italic } from "@tiptap/extension-italic";
import { Link } from "@tiptap/extension-link";
import { BulletList, ListItem, ListKeymap, OrderedList } from "@tiptap/extension-list";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type Editor as Tiptap, type NodeViewProps } from "@tiptap/react";
import { ChartView, PhotoView, type FactRow } from "@/components/Rich";
import type { Photo } from "@/lib/admin/photo";
import { fromDoc, toDoc, type Doc } from "@/lib/admin/rich-doc";
import type { LinkTarget } from "@/lib/admin/weave";
import { canTie, chartRows, imageUrl, measure, parseBlock, RIGHTS, safeHref, writeBlock, type ChartFigure, type Figure, type ImageFigure, type Rights } from "@/lib/rich";

/**
 * Ô soạn có định dạng. Người viết thấy chữ đậm, liên kết, con số và hình đúng như sẽ hiện; bài vẫn lưu là chuỗi chữ theo `lib/rich.ts`.
 * Chỉ có những dạng bộ ký hiệu đó biết: dán từ Word hay trang web thì phông, màu, cỡ chữ tự rụng.
 */
export type RichTools = { targets: LinkTarget[]; indicators: { slug: string; name: string }[]; imageBase: string; upload: (file: File) => Promise<Photo> };
type Props = { value: string; onChange: (value: string) => void; label: string; facts: readonly FactRow[]; lang: "vi" | "en"; disabled: boolean; tools: RichTools; /** Có danh sách và hình; tắt thì chỉ một đoạn chữ. */ blocks: boolean; spot?: string };

const field = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-normal";
const small = "min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50 sm:min-h-9";
type Shared = { facts: readonly FactRow[]; lang: "vi" | "en"; tools: RichTools; disabled: boolean; edit: (at: number, figure: Figure) => void };
const Ctx = createContext<Shared | null>(null);

function FactChip({ node }: NodeViewProps) {
  const { facts } = useContext(Ctx)!, label = String(node.attrs.label), value = facts.find((f) => f.label.trim() === label)?.value.trim();
  return (
    <NodeViewWrapper as="span" data-chip title={value ? `${label}: lấy từ bảng dữ kiện` : `"${label}" không còn trong bảng dữ kiện`}
      className={`rounded px-1 tabular-nums ${value ? "bg-neutral-200" : "bg-red-100 font-semibold text-red-700"}`}>{value || "mất số"}</NodeViewWrapper>
  );
}

function FigureBox({ node, getPos, deleteNode, selected }: NodeViewProps) {
  const { facts, lang, tools, disabled, edit } = useContext(Ctx)!, figure = node.attrs.figure as Figure;
  const problem = figure.kind === "chart" ? chartRows(figure.facts, facts, lang) : null;
  return (
    <NodeViewWrapper data-figure-box contentEditable={false} className={`my-3 rounded-xl border p-3 ${selected ? "border-neutral-900" : "border-neutral-200"}`}>
      <div className="flex items-center gap-2 text-sm">
        <span className="min-w-0 flex-1 font-semibold">{figure.kind === "chart" ? "Biểu đồ" : figure.kind === "image" ? "Ảnh" : `Chỉ số: ${tools.indicators.find((i) => i.slug === figure.slug)?.name ?? figure.slug}`}</span>
        {!disabled && figure.kind !== "indicator" && <button type="button" className={small} onClick={() => { const at = getPos(); if (at !== undefined) edit(at, figure); }}>Sửa</button>}
        {!disabled && <button type="button" className={small} onClick={() => deleteNode()}>Bỏ</button>}
      </div>
      {figure.kind === "indicator" && <p className="mt-1 text-sm text-neutral-600">Đường diễn biến lấy thẳng từ trang chỉ số, tự cập nhật. Bấm Xem trước để thấy hình.</p>}
      {figure.kind === "chart" && (problem && "problem" in problem ? <p className="mt-1 text-sm font-semibold text-red-700">{problem.problem}</p> : <ChartView figure={figure} facts={facts} locale={lang} />)}
      {figure.kind === "image" && <PhotoView figure={figure} base={tools.imageBase} locale={lang} />}
    </NodeViewWrapper>
  );
}

const Fact = Node.create({
  name: "fact", group: "inline", inline: true, atom: true, selectable: true,
  addAttributes: () => ({ label: { default: "", parseHTML: (el) => el.getAttribute("data-fact") ?? "", renderHTML: (a) => ({ "data-fact": a.label }) } }),
  parseHTML: () => [{ tag: "span[data-fact]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(FactChip, { as: "span" }),
});
const FigureNode = Node.create({
  name: "figure", group: "block", atom: true, selectable: true, draggable: true,
  addAttributes: () => ({
    figure: {
      default: null,
      // Chép hình từ phần này sang phần khác: đọc lại qua đúng bộ đọc của bài, nên HTML lạ không tạo được hình.
      parseHTML: (el) => { const b = parseBlock(el.getAttribute("data-figure") ?? ""); return b.type === "figure" ? b.figure : null; },
      renderHTML: (a) => ({ "data-figure": a.figure ? writeBlock({ type: "figure", figure: a.figure as Figure }) : "" }),
    },
  }),
  parseHTML: () => [{ tag: "div[data-figure]", getAttrs: (el) => (parseBlock(el.getAttribute("data-figure") ?? "").type === "figure" ? null : false) }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(FigureBox),
});
const SafeLink = Link.configure({ openOnClick: false, autolink: false, linkOnPaste: true, isAllowedUri: (url) => safeHref(url) !== null, HTMLAttributes: { target: null, rel: null, class: "font-semibold text-accent underline underline-offset-4" } });
const BASE = [Paragraph, Text, UndoRedo, Fact];
const LINE = [Document.extend({ content: "paragraph" }), ...BASE];
const FULL = [Document, ...BASE, Bold, Italic, SafeLink, BulletList.configure({ HTMLAttributes: { class: "list-disc pl-6" } }), OrderedList.configure({ HTMLAttributes: { class: "list-decimal pl-6" } }), ListItem.extend({ content: "paragraph" }), ListKeymap, FigureNode];

type Panel = { kind: "link" } | { kind: "fact" } | { kind: "indicator" } | { kind: "chart"; at: number | null; figure: ChartFigure } | { kind: "image"; at: number | null; figure: ImageFigure | null };

export default function RichField({ value, onChange, label, facts, lang, disabled, tools, blocks, spot }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const last = useRef(value), send = useRef(onChange);
  useEffect(() => { send.current = onChange; });
  const editor = useEditor({
    extensions: blocks ? FULL : LINE, content: toDoc(value, blocks), editable: !disabled, immediatelyRender: false,
    editorProps: { attributes: { role: "textbox", "aria-label": label, "aria-multiline": "true", lang, class: `rich ${blocks ? "min-h-32" : "min-h-20"} px-3 py-2 text-base leading-relaxed outline-none` } },
    onUpdate: ({ editor: e }) => { last.current = fromDoc(e.getJSON() as Doc, blocks); send.current(last.current); },
  });
  // Chữ đổi từ bên ngoài (khôi phục bản cũ, bấm gợi ý, đổi tên dữ kiện) thì nạp lại; chữ do chính ô này gửi lên thì thôi, để con trỏ không nhảy.
  useEffect(() => {
    if (!editor || value === last.current) return;
    last.current = value;
    editor.commands.setContent(toDoc(value, blocks), { emitUpdate: false });
  }, [editor, value, blocks]);
  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);

  const close = () => { setPanel(null); editor?.commands.focus(); };
  const put = (at: number | null, figure: Figure) => {
    if (!editor) return;
    if (at !== null && editor.state.doc.nodeAt(at)?.type.name === "figure") editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { figure }));
    else {
      // Đặt hình sau khối đang đứng, không cắt đôi câu; kèm một đoạn trống nếu hình nằm cuối, để còn chỗ gõ tiếp.
      const { $to } = editor.state.selection, after = $to.depth > 0 ? $to.after(1) : $to.pos;
      const empty = $to.depth === 1 && $to.parent.content.size === 0; // đang ở dòng trống: hình thay luôn dòng đó
      editor.chain().insertContentAt(empty ? { from: $to.before(1), to: after } : after, [{ type: "figure", attrs: { figure } }, ...(after >= editor.state.doc.content.size ? [{ type: "paragraph" }] : [])]).run();
    }
    close();
  };
  const edit = (at: number, figure: Figure) => { if (figure.kind !== "indicator") setPanel(figure.kind === "chart" ? { kind: "chart", at, figure } : { kind: "image", at, figure }); };
  if (!editor) return <div className={`rounded-lg border border-neutral-300 ${blocks ? "min-h-44" : "min-h-32"}`} />;
  return (
    <Ctx value={{ facts, lang, tools, disabled, edit }}>
      <div data-o={spot} className="scroll-mt-4 rounded-lg border border-neutral-300 bg-white font-normal focus-within:border-neutral-900">
        {/* Thanh nút và bảng con bám mép trên khi cuộn: phần dài vẫn bấm được ngay chỗ đang gõ. */}
        {!disabled && (
          <div className="sticky top-0 z-10 rounded-t-lg bg-white">
            <Toolbar editor={editor} blocks={blocks} panel={panel} open={setPanel} facts={facts} tools={tools} />
            {panel && (
              // Phím Enter trong bảng con không được gửi cả biểu mẫu.
              <div className="max-h-[70dvh] overflow-y-auto border-b border-neutral-200 p-3" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
                {panel.kind === "link" && <LinkPanel editor={editor} targets={tools.targets} close={close} />}
                {panel.kind === "fact" && <FactPanel facts={facts} pick={(l) => { editor.chain().focus().insertContent({ type: "fact", attrs: { label: l } }).run(); setPanel(null); }} close={close} />}
                {panel.kind === "indicator" && <Pick title="Chỉ số tài chính" list={tools.indicators.map((i) => ({ key: i.slug, text: i.name }))} empty="Trang chưa có chỉ số nào." pick={(slug) => put(null, { kind: "indicator", slug })} close={close} />}
                {panel.kind === "chart" && <ChartPanel key={panel.at ?? "new"} facts={facts} lang={lang} start={panel.figure} done={(f) => put(panel.at, f)} close={close} />}
                {panel.kind === "image" && <ImagePanel key={panel.at ?? "new"} base={tools.imageBase} upload={tools.upload} start={panel.figure} done={(f) => put(panel.at, f)} close={close} />}
              </div>
            )}
          </div>
        )}
        <EditorContent editor={editor} />
      </div>
    </Ctx>
  );
}

function Toolbar({ editor, blocks, panel, open, facts, tools }: { editor: Tiptap; blocks: boolean; panel: Panel | null; open: (p: Panel | null) => void; facts: readonly FactRow[]; tools: RichTools }) {
  const on = useEditorState({ editor, selector: ({ editor: e }) => ({ bold: e.isActive("bold"), italic: e.isActive("italic"), link: e.isActive("link"), ul: e.isActive("bulletList"), ol: e.isActive("orderedList") }) });
  const button = (name: string, face: ReactNode, active: boolean, act: () => void, off = false) => (
    <button key={name} type="button" title={name} aria-label={name} aria-pressed={active} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={act} className={`min-h-11 min-w-9 shrink-0 rounded px-2 text-sm font-semibold disabled:opacity-40 sm:min-h-8 sm:min-w-8 ${active ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}>{face}</button>
  );
  const toggle = (p: Panel) => open(panel?.kind === p.kind ? null : p);
  const usable = facts.filter((f) => canTie(f.label) && f.value.trim()).length;
  return (
    <div role="toolbar" aria-label="Định dạng" className="flex items-center gap-0.5 overflow-x-auto border-b border-neutral-200 p-1 [scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,black_82%,transparent)] max-sm:pr-14">
      {blocks && button("Chữ đậm", <strong>B</strong>, on.bold, () => editor.chain().focus().toggleBold().run())}
      {blocks && button("Chữ nghiêng", <em className="font-serif">I</em>, on.italic, () => editor.chain().focus().toggleItalic().run())}
      {blocks && button("Danh sách chấm", "•—", on.ul, () => editor.chain().focus().toggleBulletList().run())}
      {blocks && button("Danh sách số", "1.", on.ol, () => editor.chain().focus().toggleOrderedList().run())}
      {blocks && button("Liên kết", "Liên kết", on.link || panel?.kind === "link", () => toggle({ kind: "link" }))}
      {button("Số từ bảng dữ kiện", "Số", panel?.kind === "fact", () => toggle({ kind: "fact" }), usable === 0)}
      {blocks && button("Biểu đồ từ bảng dữ kiện", "Biểu đồ", panel?.kind === "chart", () => toggle({ kind: "chart", at: null, figure: { kind: "chart", title: "", facts: [] } }), usable < 2)}
      {blocks && button("Chỉ số tài chính", "Chỉ số", panel?.kind === "indicator", () => toggle({ kind: "indicator" }), tools.indicators.length === 0)}
      {blocks && button("Ảnh", "Ảnh", panel?.kind === "image", () => toggle({ kind: "image", at: null, figure: null }))}
    </div>
  );
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
/** Danh sách chọn có ô tìm, gõ không dấu cũng được. */
function Pick({ title, list, empty, pick, close }: { title: string; list: { key: string; text: string; side?: string }[]; empty: string; pick: (key: string) => void; close: () => void }) {
  const [q, setQ] = useState("");
  const shown = list.filter((x) => plain(x.text).includes(plain(q.trim()))).slice(0, 40);
  return (
    <div>
      <div className="flex gap-2"><input autoFocus type="search" aria-label={`Tìm: ${title}`} placeholder={title} className={field} value={q} onChange={(e) => setQ(e.target.value)} /><button type="button" className={small} onClick={close}>Đóng</button></div>
      <ul className="mt-2 max-h-56 overflow-y-auto overscroll-contain">
        {shown.map((x) => <li key={x.key}><button type="button" onClick={() => pick(x.key)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded px-2 py-1 text-left text-sm hover:bg-neutral-100 sm:min-h-8"><span className="min-w-0">{x.text}</span>{x.side && <strong className="shrink-0 tabular-nums">{x.side}</strong>}</button></li>)}
      </ul>
      {shown.length === 0 && <p className="text-sm text-neutral-600">{list.length === 0 ? empty : "Không có mục nào khớp."}</p>}
    </div>
  );
}

const tieable = (facts: readonly FactRow[]) => facts.filter((f, i) => canTie(f.label) && f.value.trim() && facts.findIndex((g) => g.label.trim() === f.label.trim()) === i).map((f) => ({ key: f.label.trim(), text: f.label.trim(), side: f.value.trim() }));
function FactPanel({ facts, pick, close }: { facts: readonly FactRow[]; pick: (label: string) => void; close: () => void }) {
  return <Pick title="Con số nào trong bảng dữ kiện?" list={tieable(facts)} empty="Bảng dữ kiện chưa có dòng nào." pick={pick} close={close} />;
}

function LinkPanel({ editor, targets, close }: { editor: Tiptap; targets: LinkTarget[]; close: () => void }) {
  const now = String(editor.getAttributes("link").href ?? "");
  const [url, setUrl] = useState(now);
  const href = safeHref(url), hits = url.trim().length < 2 || href ? [] : targets.filter((t) => t.phrases.some((p) => plain(p).includes(plain(url.trim())))).slice(0, 12);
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

function ChartPanel({ facts, lang, start, done, close }: { facts: readonly FactRow[]; lang: "vi" | "en"; start: ChartFigure; done: (f: ChartFigure) => void; close: () => void }) {
  const [title, setTitle] = useState(start.title), [picked, setPicked] = useState<string[]>(start.facts), id = useId();
  const list = tieable(facts).filter((f) => measure(f.side, lang));
  const unit = picked.length > 0 ? measure(list.find((f) => f.key === picked[0])?.side ?? "", lang)?.unit : undefined;
  const drawn = chartRows(picked, facts, lang);
  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold">Tiêu đề: điều biểu đồ cho thấy
        <input autoFocus className={field} value={title} placeholder="Ví dụ: Arsenal ghi gấp đôi số bàn của Fulham" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <fieldset className="max-h-56 overflow-y-auto overscroll-contain"><legend className="text-sm font-semibold">Chọn 2–8 dữ kiện cùng đơn vị</legend>
        {list.map((f, i) => {
          const off = unit !== undefined && measure(f.side, lang)!.unit !== unit;
          return <label key={f.key} htmlFor={`${id}-${i}`} className={`flex min-h-11 items-center gap-2 text-sm sm:min-h-8 ${off ? "opacity-40" : ""}`}><input id={`${id}-${i}`} type="checkbox" disabled={off} checked={picked.includes(f.key)} onChange={(e) => setPicked((old) => (e.target.checked ? [...old, f.key] : old.filter((x) => x !== f.key)))} /><span className="min-w-0 flex-1">{f.text}</span><strong className="tabular-nums">{f.side}</strong></label>;
        })}
      </fieldset>
      {"rows" in drawn && <ChartView figure={{ kind: "chart", title: title || "(Chưa có tiêu đề)", facts: picked }} facts={facts} locale={lang} />}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={small} disabled={"problem" in drawn || title.trim().length < 10} onClick={() => done({ kind: "chart", title: title.trim(), facts: picked })}>{start.facts.length > 0 ? "Lưu biểu đồ" : "Chèn biểu đồ"}</button>
        <button type="button" className={small} onClick={close}>Đóng</button>
        {"problem" in drawn && picked.length > 0 && <span className="text-sm text-neutral-600">{drawn.problem}</span>}
      </div>
    </div>
  );
}

const RIGHTS_ASK: Record<Rights, string> = { own: "Ảnh do mình chụp hoặc vẽ", licensed: "Được chủ ảnh cho phép, có giấy phép", cc: "Creative Commons", public: "Phạm vi công cộng" };
function ImagePanel({ base, upload, start, done, close }: { base: string; upload: RichTools["upload"]; start: ImageFigure | null; done: (f: ImageFigure) => void; close: () => void }) {
  const [photo, setPhoto] = useState<Photo | null>(start), [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });
  const [f, setF] = useState({ alt: start?.alt ?? "", caption: start?.caption ?? "", credit: start?.credit ?? "", rights: (start?.rights ?? "") as Rights | "", source: start?.source ?? "" });
  const text = (key: "alt" | "caption" | "credit" | "source", name: string, hint: string) => <label className="block text-sm font-semibold">{name}<input className={field} value={f[key]} placeholder={hint} onChange={(e) => setF((old) => ({ ...old, [key]: e.target.value }))} /></label>;
  async function choose(file: File | undefined) {
    if (!file) return;
    setState({ busy: true, error: "" });
    try { setPhoto(await upload(file)); setState({ busy: false, error: "" }); } catch (e) { setState({ busy: false, error: e instanceof Error ? e.message : "Không tải được ảnh." }); }
  }
  const missing = !photo ? "Chọn ảnh trước." : f.alt.trim().length < 10 ? "Mô tả ảnh cần ít nhất 10 ký tự." : !f.rights ? "Chọn quyền dùng ảnh." : !f.credit.trim() ? "Ghi người chụp hoặc nơi giữ quyền." : f.rights !== "own" && !safeHref(f.source) ? "Cần đường dẫn https:// tới nơi ghi giấy phép." : "";
  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">Ảnh được nén ngay trên máy này và bỏ vị trí chụp trước khi gửi đi. Ảnh trận đấu trên báo và mạng xã hội gần như luôn có bản quyền: không chắc quyền thì dùng biểu đồ.</p>
      <label className="block text-sm font-semibold">Tệp ảnh<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={state.busy} className={`${field} file:mr-3 file:rounded file:border-0 file:bg-neutral-200 file:px-2 file:py-1`} onChange={(e) => void choose(e.target.files?.[0])} /></label>
      {state.busy && <p role="status" className="text-sm">Đang nén và tải lên…</p>}
      {state.error && <p role="alert" className="text-sm font-semibold text-red-700">{state.error}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo && <img src={imageUrl(base, photo.file)} alt="" width={photo.w} height={photo.h} className="h-auto max-h-48 w-auto rounded-lg" />}
      {text("alt", "Mô tả ảnh cho người không nhìn thấy", "Ví dụ: Khán đài sân Emirates kín chỗ trước giờ bóng lăn")}
      {text("caption", "Chú thích (không bắt buộc)", "Điều ảnh muốn nói với người đọc")}
      <label className="block text-sm font-semibold">Quyền dùng ảnh
        <select className={field} value={f.rights} onChange={(e) => setF((old) => ({ ...old, rights: e.target.value as Rights }))}><option value="">Chọn</option>{(Object.keys(RIGHTS) as Rights[]).map((r) => <option key={r} value={r}>{RIGHTS_ASK[r]}</option>)}</select>
      </label>
      {text("credit", "Người chụp hoặc nơi giữ quyền", "Tên hiện dưới ảnh")}
      {f.rights && f.rights !== "own" && text("source", "Đường dẫn tới nơi ghi giấy phép", "https://…")}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={small} disabled={missing !== "" || state.busy} onClick={() => done({ kind: "image", file: photo!.file, w: photo!.w, h: photo!.h, alt: f.alt.trim(), caption: f.caption.trim(), credit: f.credit.trim(), rights: f.rights as Rights, source: f.rights === "own" ? "" : f.source.trim() })}>{start ? "Lưu ảnh" : "Chèn ảnh"}</button>
        <button type="button" className={small} onClick={close}>Đóng</button>
        {missing && <span className="text-sm text-neutral-600">{missing}</span>}
      </div>
    </div>
  );
}
