import type { ArticleBody } from "./article-check.ts";

/**
 * Định dạng trong thân bài. Bài vẫn lưu là các chuỗi chữ (`sections[].paragraphs`), chỉ thêm một bộ ký hiệu nhỏ, không có HTML tự do:
 *   **đậm**  _nghiêng_  [chữ](/vi/… hoặc https://…)  {{Nhãn dữ kiện}}
 *   đoạn mà mọi dòng mở bằng "- " hoặc "1. " là danh sách
 *   một dòng "::chart {…}", "::indicator {…}", "::image {…}" là một hình
 * `{{Nhãn}}` không chứa con số: số lấy từ bảng dữ kiện của bài, nên sửa bảng một chỗ là cả bài đổi theo.
 * Chuỗi viết trước khi có định dạng vẫn đọc ra đúng như cũ. Hàm thuần.
 */
export type Run = { text: string; bold?: true; italic?: true; href?: string; /** Nhãn dữ kiện; khi có thì `text` rỗng. */ fact?: string };
export const RIGHTS = {
  own: { vi: "Ảnh của Sports Finance Radar", en: "Own photo" },
  licensed: { vi: "Dùng theo giấy phép", en: "Used under licence" },
  cc: { vi: "Giấy phép Creative Commons", en: "Creative Commons licence" },
  public: { vi: "Phạm vi công cộng", en: "Public domain" },
} as const;
export type Rights = keyof typeof RIGHTS;
export type ChartFigure = { kind: "chart"; title: string; facts: string[] };
export type IndicatorFigure = { kind: "indicator"; slug: string };
/** `file`: tên tệp trong kho ảnh của trang, không phải đường dẫn: bài không bao giờ trỏ tới ảnh ở nơi khác. */
export type ImageFigure = { kind: "image"; file: string; w: number; h: number; alt: string; caption: string; credit: string; rights: Rights; source: string };
export type Figure = ChartFigure | IndicatorFigure | ImageFigure;
export type Block = { type: "p"; runs: Run[] } | { type: "ul" | "ol"; items: Run[][] } | { type: "figure"; figure: Figure } | { type: "broken" };
type Facts = readonly { label: string; value: string }[];

/** Chỉ hai dạng: trang của mình ("/vi/…", "/en/…") và https. Mọi thứ khác (javascript:, http:, //…) bị bỏ, chữ vẫn giữ. */
export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^\/(vi|en)(\/[^\s()\\]*)?([?#][^\s()\\]*)?$/.test(h)) return h;
  return /^https:\/\/[^\s/()\\@]+\.[^\s/()\\@]+(\/[^\s()\\]*)?([?#][^\s()\\]*)?$/.test(h) ? h : null;
}

const SPECIAL = /[\\*_[\]{}]/g;
const escape = (s: string) => s.replace(SPECIAL, "\\$&");
/** Vị trí của `mark` tính từ `from`, bỏ qua ký tự đã thoát và phần nằm trong {{…}}. */
function closing(s: string, mark: string, from: number): number {
  for (let i = from; i < s.length; i += 1) {
    if (s[i] === "\\") { i += 1; continue; }
    if (mark !== "}}" && s.startsWith("{{", i)) { const end = s.indexOf("}}", i); if (end > 0) { i = end + 1; continue; } }
    if (s.startsWith(mark, i)) return i;
  }
  return -1;
}

export function parseInline(s: string, style: Omit<Run, "text" | "fact"> = {}): Run[] {
  const out: Run[] = [];
  let plain = "";
  const flush = () => { if (plain) out.push({ text: plain, ...style }); plain = ""; };
  let i = 0;
  while (i < s.length) {
    if (s[i] === "\\" && i + 1 < s.length && /[\\*_[\]{}\-.:]/.test(s[i + 1]!)) { plain += s[i + 1]; i += 2; continue; }
    if (s.startsWith("{{", i)) {
      const end = s.indexOf("}}", i + 2), label = end > 0 ? s.slice(i + 2, end).trim() : "";
      if (label) { flush(); out.push({ text: "", ...style, fact: label }); i = end + 2; continue; }
    }
    if (s.startsWith("**", i) && !style.bold) {
      const end = closing(s, "**", i + 2);
      if (end > i + 2) { flush(); out.push(...parseInline(s.slice(i + 2, end), { ...style, bold: true })); i = end + 2; continue; }
    }
    if (s[i] === "_" && !style.italic) {
      const end = closing(s, "_", i + 1);
      if (end > i + 1) { flush(); out.push(...parseInline(s.slice(i + 1, end), { ...style, italic: true })); i = end + 1; continue; }
    }
    if (s[i] === "[" && !style.href) {
      const end = closing(s, "]", i + 1), close = end > 0 && s[end + 1] === "(" ? s.indexOf(")", end + 2) : -1;
      if (end > i + 1 && close > 0) {
        const href = safeHref(s.slice(end + 2, close));
        flush();
        out.push(...parseInline(s.slice(i + 1, end), { ...style, ...(href && { href }) }));
        i = close + 1;
        continue;
      }
    }
    plain += s[i];
    i += 1;
  }
  flush();
  return out;
}

export function writeInline(runs: readonly Run[]): string {
  const wrap = (list: readonly Run[], key: "href" | "bold" | "italic", inner: (l: readonly Run[]) => string): string => {
    let out = "";
    for (let i = 0; i < list.length; ) {
      let j = i + 1;
      while (j < list.length && list[j]![key] === list[i]![key]) j += 1;
      const body = inner(list.slice(i, j)), value = list[i]![key];
      const href = key === "href" && value ? safeHref(String(value)) : null;
      out += !value ? body : key === "href" ? (href ? `[${body}](${href})` : body) : key === "bold" ? `**${body}**` : `_${body}_`;
      i = j;
    }
    return out;
  };
  const kept = runs.filter((r) => r.fact || r.text);
  return wrap(kept, "href", (a) => wrap(a, "bold", (b) => wrap(b, "italic", (c) => c.map((r) => (r.fact ? `{{${r.fact}}}` : escape(r.text))).join(""))));
}

const BULLET = /^-\s+/, NUMBER = /^\d{1,2}\.\s+/;
const FIGURE = /^::(chart|indicator|image)\s+(\{.*\})$/;
export const IMAGE_FILE = /^[0-9a-f]{32}-(1600|800)\.(webp|jpg)$/;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function readFigure(kind: string, json: string): Figure | null {
  let v: Record<string, unknown>;
  try { v = JSON.parse(json) as Record<string, unknown>; } catch { return null; }
  if (kind === "chart") return { kind, title: str(v.title), facts: Array.isArray(v.facts) ? v.facts.map(str).filter(Boolean) : [] };
  if (kind === "indicator") return /^[a-z0-9-]+$/.test(str(v.slug)) ? { kind, slug: str(v.slug) } : null;
  const file = str(v.file), w = Number(v.w), h = Number(v.h), rights = str(v.rights);
  if (!IMAGE_FILE.test(file) || !(w > 0) || !(h > 0) || !(rights in RIGHTS)) return null;
  const source = safeHref(str(v.source)) ?? "";
  return { kind: "image", file, w: Math.round(w), h: Math.round(h), alt: str(v.alt), caption: str(v.caption), credit: str(v.credit), rights: rights as Rights, source };
}

export function parseBlock(s: string): Block {
  if (/^::(chart|indicator|image)\s/.test(s)) {
    const m = s.match(FIGURE), figure = m && readFigure(m[1]!, m[2]!);
    return figure ? { type: "figure", figure } : { type: "broken" };
  }
  const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const [type, mark] of [["ul", BULLET], ["ol", NUMBER]] as const) {
    if (lines.length > 0 && lines.every((l) => mark.test(l))) return { type, items: lines.map((l) => parseInline(l.replace(mark, ""))) };
  }
  return { type: "p", runs: parseInline(lines.join(" ")) };
}

export function writeBlock(b: Exclude<Block, { type: "broken" }>): string {
  if (b.type === "figure") { const { kind, ...rest } = b.figure; return `::${kind} ${JSON.stringify(rest)}`; }
  if (b.type === "p") {
    // Đoạn chữ thường tình cờ mở đầu như danh sách hay hình thì thoát ký tự đầu, để đọc lại vẫn là đoạn chữ.
    return writeInline(b.runs).trim().replace(/^(-)(?=\s)/, "\\-").replace(/^(\d{1,2})\.(?=\s)/, "$1\\.").replace(/^::/, "\\::");
  }
  return b.items.map(writeInline).filter((t) => t.trim()).map((t, i) => `${b.type === "ul" ? "-" : `${i + 1}.`} ${t.trim()}`).join("\n");
}

/** Cắt chữ của một phần thành các khối. Trong một đoạn thường, xuống dòng đơn chỉ là khoảng trắng; trong danh sách thì mỗi dòng là một mục. */
export function splitBlocks(text: string): string[] {
  return text.split(/\n\s*\n/).map((p) => {
    const lines = p.split("\n").map((l) => l.trim()).filter(Boolean);
    const list = lines.every((l) => BULLET.test(l)) || lines.every((l) => NUMBER.test(l));
    return lines.join(list ? "\n" : " ");
  }).filter(Boolean);
}

const valueOf = (label: string, facts: Facts) => facts.find((f) => f.label.trim() === label)?.value.trim();
export const runText = (r: Run, facts: Facts) => (r.fact ? (valueOf(r.fact, facts) ?? "") : r.text);
export const inlineText = (s: string, facts: Facts) => parseInline(s).map((r) => runText(r, facts)).join("");

/** Chữ người đọc thấy trong một khối, không còn ký hiệu. Bộ kiểm, bộ chấm và dữ liệu cho máy tìm kiếm đều đọc bản này. */
export function blockText(s: string, facts: Facts): string {
  const b = parseBlock(s), line = (runs: Run[]) => runs.map((r) => runText(r, facts)).join("");
  if (b.type === "p") return line(b.runs);
  if (b.type === "broken") return "";
  if (b.type !== "figure") return b.items.map(line).join("\n");
  if (b.figure.kind === "indicator") return "";
  return b.figure.kind === "chart" ? b.figure.title : [b.figure.alt, b.figure.caption].filter(Boolean).join("\n");
}

/** Cùng một bài, mọi ký hiệu đã đổi thành chữ thường. Số đoạn và thứ tự giữ nguyên. */
export function plainBody(body: ArticleBody): ArticleBody {
  const facts = body.key_numbers;
  return { ...body, answer_box: inlineText(body.answer_box, facts), sections: body.sections.map((s) => ({ ...s, paragraphs: s.paragraphs.map((p) => blockText(p, facts)) })) };
}

export function runsOf(s: string): Run[] {
  const b = parseBlock(s);
  return b.type === "p" ? b.runs : b.type === "ul" || b.type === "ol" ? b.items.flat() : [];
}
export function figuresOf(body: Pick<ArticleBody, "sections">): Figure[] {
  return body.sections.flatMap((s) => s.paragraphs.flatMap((p) => { const b = parseBlock(p); return b.type === "figure" ? [b.figure] : []; }));
}
/** Mọi liên kết trong thân bài, mỗi địa chỉ một lần. */
export function hrefsOf(body: Pick<ArticleBody, "sections">): string[] {
  return [...new Set(body.sections.flatMap((s) => s.paragraphs.flatMap((p) => runsOf(p).flatMap((r) => (r.href ? [r.href] : [])))))];
}

/** Đổi tên một dòng dữ kiện: con số đã gắn và biểu đồ trong bài đi theo tên mới. */
export function renameFact(text: string, from: string, to: string): string {
  if (!from || from === to || !text.includes(from)) return text;
  return splitBlocks(text).map((s) => {
    const b = parseBlock(s), turn = (runs: Run[]) => runs.map((r) => (r.fact === from ? { ...r, fact: to } : r));
    if (b.type === "p") return b.runs.some((r) => r.fact === from) ? writeBlock({ ...b, runs: turn(b.runs) }) : s;
    if (b.type === "ul" || b.type === "ol") return writeBlock({ ...b, items: b.items.map(turn) });
    if (b.type === "figure" && b.figure.kind === "chart") return writeBlock({ type: "figure", figure: { ...b.figure, facts: b.figure.facts.map((f) => (f === from ? to : f)) } });
    return s;
  }).join("\n\n");
}
/** Nhãn dùng được làm con số gắn trong câu. */
export const canTie = (label: string) => label.trim() !== "" && !/[{}\n]/.test(label);

export type ChartRow = { label: string; value: string; share: number };
/** Đọc "57%", "1.234,5 tỉ", "€ 40m" thành số và đơn vị. Tỉ số, khoảng, số âm thì không vẽ thành cột được. */
export function measure(value: string, lang: "vi" | "en"): { n: number; unit: string } | null {
  const m = value.trim().match(/^(\D*?)(\d[\d.,]*)(\D*)$/);
  if (!m || /[-–−]/.test(m[1]! + m[3]!)) return null;
  const digits = lang === "vi" ? m[2]!.replace(/\./g, "").replace(",", ".") : m[2]!.replace(/,/g, "");
  const n = Number(digits);
  return Number.isFinite(n) ? { n, unit: `${m[1]!.trim()}|${m[3]!.trim().toLowerCase()}` } : null;
}
/** Các cột của biểu đồ, hoặc lý do chưa vẽ được. Chỉ so những số cùng đơn vị; cột luôn bắt đầu từ 0. */
export function chartRows(labels: readonly string[], facts: Facts, lang: "vi" | "en"): { rows: ChartRow[] } | { problem: string } {
  if (labels.length < 2 || labels.length > 8) return { problem: "Biểu đồ cần từ 2 đến 8 dữ kiện." };
  const read = labels.map((label) => { const value = valueOf(label, facts); return { label, value, m: value === undefined ? null : measure(value, lang) }; });
  const lost = read.find((r) => !r.value);
  if (lost) return { problem: `Biểu đồ dùng dữ kiện "${lost.label}" không còn trong bảng.` };
  const odd = read.find((r) => r.m === null);
  if (odd) return { problem: `"${odd.label}" là ${odd.value}, không vẽ thành cột được.` };
  if (new Set(read.map((r) => r.m!.unit)).size > 1) return { problem: "Các dữ kiện trong biểu đồ không cùng đơn vị." };
  const percent = read[0]!.m!.unit === "|%", top = Math.max(...read.map((r) => r.m!.n));
  const max = percent && top <= 100 ? 100 : top;
  return { rows: read.map((r) => ({ label: r.label, value: r.value!, share: max === 0 ? 0 : r.m!.n / max })) };
}

/** Đường dẫn công khai của ảnh trong kho Supabase. Ảnh nhỏ chỉ có khi ảnh gốc rộng hơn 800. */
export const IMAGE_BUCKET = "bai-viet";
export const imageUrl = (base: string, file: string, width: 800 | 1600 = 1600) => `${base.replace(/\/$/, "")}/storage/v1/object/public/${IMAGE_BUCKET}/${width === 800 ? file.replace("-1600.", "-800.") : file}`;
