import { canTie, hrefsOf, mapRuns, parseBlock, runsOf, safeHref, splitBlocks, writeBlock, type Run } from "../rich.ts";
import type { Draft } from "./article.ts";

/**
 * Nối bài với phần còn lại của trang: tìm chỗ đã nhắc tới một đội, thuật ngữ, bài khác mà chưa có liên kết,
 * và con số gõ tay trùng đúng một dòng của bảng dữ kiện. Người viết bấm từng gợi ý; không gì tự chèn. Hàm thuần.
 */
export type LinkTarget = { phrases: string[]; /** Tên chỉ dùng để tìm trong ô chọn trang; không tự gợi ý gắn liên kết. */ also?: string[]; href: string; what: string };
export type Idea = { id: string; section: number; found: string; around: string; apply: { href: string } | { fact: string }; what: string };

const EDGE = "[\\p{L}\\p{N}]";
const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Không khớp giữa từ, và số không khớp giữa một số dài hơn, ngày, giờ hay tỉ số ("42" trong "1.42", "42%", "17" trong "17/5"). */
const finder = (phrase: string, number: boolean) =>
  new RegExp(number ? `(?<!${EDGE}|\\d[.,:/–-]|[–-])${quote(phrase)}(?!${EDGE}|%|[.,:/–-]\\d|[–])` : `(?<!${EDGE})${quote(phrase)}(?!${EDGE})`, number ? "u" : "iu");

/** Vị trí đầu tiên của cụm từ trong chữ chưa có liên kết và không phải con số đã gắn. */
function locate(text: string, phrase: string, number: boolean): { block: number; run: number; at: number; found: string; around: string } | null {
  const re = finder(phrase, number), blocks = splitBlocks(text);
  for (let block = 0; block < blocks.length; block += 1) {
    if (blocks[block]!.startsWith("### ")) continue; // tiêu đề nhỏ không gắn liên kết hay con số
    const runs = runsOf(blocks[block]!);
    for (let run = 0; run < runs.length; run += 1) {
      const r = runs[run]!, m = r.fact || r.href ? null : re.exec(r.text);
      if (m) return { block, run, at: m.index, found: m[0], around: `${m.index > 28 ? "…" : ""}${r.text.slice(Math.max(0, m.index - 28), m.index + m[0].length + 28)}${m.index + m[0].length + 28 < r.text.length ? "…" : ""}` };
    }
  }
  return null;
}

function replaceAt(text: string, spot: NonNullable<ReturnType<typeof locate>>, make: (r: Run) => Run): string {
  const blocks = splitBlocks(text), b = parseBlock(blocks[spot.block]!);
  let seen = -1;
  const turn = (runs: Run[]) => runs.flatMap((r) => {
    seen += 1;
    if (seen !== spot.run) return [r];
    return [{ ...r, text: r.text.slice(0, spot.at) }, make({ ...r, text: spot.found }), { ...r, text: r.text.slice(spot.at + spot.found.length) }].filter((x) => x.text || x.fact);
  });
  const next = mapRuns(b, turn);
  if (next.type !== "broken") blocks[spot.block] = writeBlock(next);
  return blocks.join("\n\n");
}

/** Mỗi đích chỉ gợi ý một lần, ở chỗ nhắc đầu tiên; đích đã được dẫn trong bài thì thôi. Cụm dài xét trước để "Radar Index" không bị "Index" giành chỗ. */
export function linkIdeas(d: Pick<Draft, "sections">, targets: readonly LinkTarget[], limit = 6): Idea[] {
  const used = new Set(hrefsOf({ sections: d.sections.map((s) => ({ ...s, paragraphs: splitBlocks(s.text) })) }));
  const taken = new Set<string>(), out: Idea[] = [];
  for (const { phrase, t } of targets.flatMap((t) => t.phrases.filter((p) => p.trim().length >= 3).map((phrase) => ({ phrase, t }))).sort((a, b) => b.phrase.length - a.phrase.length)) {
    if (used.has(t.href)) continue;
    for (let section = 0; section < d.sections.length; section += 1) {
      const spot = locate(d.sections[section]!.text, phrase, false), key = spot && `${section}|${spot.block}|${spot.run}|${spot.at}`;
      if (!spot || taken.has(key!)) continue;
      used.add(t.href);
      taken.add(key!);
      out.push({ id: `l:${t.href}`, section, found: spot.found, around: spot.around, apply: { href: t.href }, what: t.what });
      break;
    }
  }
  return out.sort((a, b) => a.section - b.section).slice(0, limit);
}

/** Con số gõ tay trùng đúng một dòng dữ kiện. Số một chữ số thì quá dễ trùng nhầm nên bỏ qua; hai dòng cùng giá trị thì không đoán. */
export function numberIdeas(d: Pick<Draft, "sections" | "facts">, limit = 6): Idea[] {
  const times = new Map<string, number>();
  for (const f of d.facts) times.set(f.value.trim(), (times.get(f.value.trim()) ?? 0) + 1);
  const out: Idea[] = [];
  for (const f of d.facts) {
    const value = f.value.trim(), label = f.label.trim();
    if (!/\d/.test(value) || value.length < 2 || times.get(value) !== 1 || !canTie(label)) continue;
    d.sections.forEach((s, section) => {
      const spot = locate(s.text, value, true);
      if (spot) out.push({ id: `n:${section}:${label}`, section, found: spot.found, around: spot.around, apply: { fact: label }, what: label });
    });
  }
  return out.sort((a, b) => a.section - b.section).slice(0, limit);
}

/** Làm đúng một gợi ý. Chữ đã đổi từ lúc gợi ý thì tìm lại; không còn thì giữ nguyên. */
export function applyIdea(d: Draft, idea: Idea): Draft {
  const s = d.sections[idea.section], spot = s && locate(s.text, idea.found, "fact" in idea.apply);
  if (!s || !spot || ("href" in idea.apply && !safeHref(idea.apply.href))) return d;
  const { apply } = idea;
  const text = replaceAt(s.text, spot, (r) => ("href" in apply ? { ...r, href: apply.href } : { ...r, text: "", fact: apply.fact }));
  return { ...d, sections: d.sections.map((x, i) => (i === idea.section ? { ...x, text } : x)) };
}
