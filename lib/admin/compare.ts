import { parseBlock, type ImageFigure } from "../rich.ts";
import { bodyOf, KINDS, LAYERS, type Draft, type EditKind } from "./article.ts";

/** So hai bản của một bài: người duyệt đọc phần đổi thay vì đọc lại cả bài. Hàm thuần. */
export type Change = { where: string; before: string; after: string };

/** Bỏ phần đầu và phần cuối giống nhau, chừa vài từ ngữ cảnh, để một chữ sửa trong đoạn dài vẫn thấy ngay. */
export function trimCommon(before: string, after: string, context = 5): { before: string; after: string } {
  const a = before.split(/\s+/).filter(Boolean), b = after.split(/\s+/).filter(Boolean);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const from = Math.max(0, head - context), keep = Math.max(0, tail - context);
  const cut = (w: string[]) => `${from > 0 ? "… " : ""}${w.slice(from, w.length - keep).join(" ")}${keep > 0 ? " …" : ""}`;
  return { before: a.length ? cut(a) : "", after: b.length ? cut(b) : "" };
}

const imageLine = (f: ImageFigure) => `[Ảnh ${f.file.slice(0, 6)}: ${f.alt}. ${f.caption} Nguồn: ${f.credit}, ${f.rights} ${f.source}]`;
/** Hình viết thành một câu cho người duyệt đọc; đoạn chữ giữ nguyên ký hiệu để thấy cả thay đổi về liên kết và số đã gắn. */
function legible(p: string): string {
  const b = parseBlock(p);
  if (b.type === "broken") return "[Hình hỏng]";
  if (b.type !== "figure") return p;
  const f = b.figure;
  switch (f.kind) {
    case "chart": return `[Biểu đồ: ${f.title}. Dữ kiện: ${f.facts.join(", ")}]`;
    case "indicator": return `[Biểu đồ chỉ số: ${f.slug}]`;
    case "image": return imageLine(f);
    case "quote": return `[Trích dẫn: "${f.text}" ${f.who}. ${f.source}]`;
    case "video": return `[Video ${f.id}: ${f.title}]`;
    case "page": return `[Thẻ trang ${f.href}: ${f.title}. ${f.note}]`;
    case "table": return `[Bảng ${f.title}: ${[f.head, ...f.rows].map((r) => r.join(" | ")).join(" / ")}]`;
  }
}

export function diffDraft(old: Draft, next: Draft): Change[] {
  const out: Change[] = [];
  const add = (where: string, before: string, after: string) => {
    const x = before.trim(), y = after.trim();
    if (x !== y) out.push({ where, ...trimCommon(x, y) });
  };
  add("Tiêu đề", old.title, next.title);
  add("Đường dẫn", old.slug, next.slug);
  add("Loại bài", KINDS[old.kind], KINDS[next.kind]);
  add("Ảnh bìa", old.cover ? imageLine(old.cover) : "", next.cover ? imageLine(next.cover) : "");
  add("Tóm tắt", old.summary, next.summary);
  add("Hộp trả lời", old.answer_box, next.answer_box);
  const a = bodyOf(old), b = bodyOf(next);
  for (let i = 0; i < Math.max(a.sections.length, b.sections.length); i += 1) {
    const x = a.sections[i], y = b.sections[i];
    add(`Phần ${i + 1}, lớp`, x ? LAYERS[x.layer] : "", y ? LAYERS[y.layer] : "");
    add(`Phần ${i + 1}, tiêu đề`, x?.heading ?? "", y?.heading ?? "");
    for (let j = 0; j < Math.max(x?.paragraphs.length ?? 0, y?.paragraphs.length ?? 0); j += 1) add(`Phần ${i + 1}, đoạn ${j + 1}`, legible(x?.paragraphs[j] ?? ""), legible(y?.paragraphs[j] ?? ""));
  }
  const rows = (label: string, m: string[], n: string[]) => { for (let i = 0; i < Math.max(m.length, n.length); i += 1) add(`${label} ${i + 1}`, m[i] ?? "", n[i] ?? ""); };
  const fact = (k: ReturnType<typeof bodyOf>["key_numbers"][number]) => `${k.label}: ${k.value}${k.live ? " (tự cập nhật)" : ""}`;
  rows("Dữ kiện", a.key_numbers.map(fact), b.key_numbers.map(fact));
  rows("Hỏi đáp", a.faq.map((f) => `${f.q} ${f.a}`), b.faq.map((f) => `${f.q} ${f.a}`));
  add("Nguồn", old.sources, next.sources);
  add("Tiêu đề SEO", old.seo_title, next.seo_title);
  add("Mô tả SEO", old.seo_description, next.seo_description);
  add("Câu tìm kiếm chính", old.focus, next.focus);
  add("Lập chỉ mục", old.noindex ? "không" : "có", next.noindex ? "không" : "có");
  const link = (d: Draft) => `giải ${d.competition_id ?? "–"}, đội ${d.team_id ?? "–"}, trận ${d.match_id ?? "–"}`;
  add("Gắn với", link(old), link(next));
  add("Tác giả", String(old.author_id ?? ""), String(next.author_id ?? ""));
  return out;
}

/**
 * Các loại sửa được chọn khi đưa bản sửa lên web; cơ sở dữ liệu kiểm lại đúng các luật này (migration 0046).
 * Nhận định mà trận đã bắt đầu: chỉ đính chính công khai. Đổi bảng dữ kiện: không còn là sửa lỗi chữ.
 */
export function editKinds(live: Draft, next: Draft, kickedOff: boolean): EditKind[] {
  if (live.kind === "preview" && kickedOff) return ["correction"];
  const facts = (d: Draft) => JSON.stringify(bodyOf(d).key_numbers);
  return facts(live) === facts(next) ? ["typo", "update", "correction"] : ["update", "correction"];
}
