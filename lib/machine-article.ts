import { checkDraft, toPayload, type Draft, type Report } from "./admin/article.ts";
import { GOOD, pointsOf, scoreFor } from "./admin/score.ts";
import type { Layer } from "./article-check.ts";
import { factStates, type SiteView } from "./fact-suggest.ts";
import { buildFinanceFacts, type FinanceSite } from "./finance-facts.ts";

/**
 * Cổng cho bài do máy soạn. Máy (mẫu câu, mô hình ngôn ngữ, hay một phiên làm việc tự động) chỉ nộp được bài nhận định của trận chưa đá,
 * và mọi dòng trong bảng dữ kiện phải khớp số trên trang: người viết được để "tự đối chiếu", máy thì không.
 * Qua cổng thì bài lên web ngay, không có người duyệt (0051, anh Lucas quyết 26/12/2026): cổng này là lớp bảo vệ duy nhất trước khi đăng,
 * sau đó lượt kiểm bài đang đăng (`lib/audit-source.ts`) so lại số sau mỗi lượt nạp. Hàm thuần.
 */
export type Incoming = {
  match_id: number; lang: "vi" | "en"; slug: string; title: string; summary: string; answer_box: string;
  sections: { layer: Layer; heading: string; text: string }[];
  facts: { label: string; value: string }[];
  faq: { q: string; a: string }[];
  /** Mỗi dòng một nguồn: "Tên nguồn | https://…". */
  sources: string;
  seo_title: string; seo_description: string; focus?: string;
};

/** Còn dưới chừng này giờ thì không nhận nữa: bài phải kịp có người đọc lại và lên web trước trận. */
export const LEAD_HOURS = 6;
const MIN_FACTS = 8;
const MIN_FAQ = 2;

const text = (v: unknown): v is string => typeof v === "string";
const rows = <T>(v: unknown, ok: (x: Record<string, unknown>) => boolean): v is T[] => Array.isArray(v) && v.every((x) => x !== null && typeof x === "object" && ok(x as Record<string, unknown>));

/** Bài tài chính: không gắn trận; `facts` là các mã (`lib/finance-facts.ts`), máy tự điền số. `topic` ghép hai ngôn ngữ thành một cặp và chặn đăng lại. */
export type IncomingFinance = Omit<Incoming, "match_id" | "facts"> & { kind: "finance"; topic: string; facts: string[] };

const WORDS = ["slug", "title", "summary", "answer_box", "sources", "seo_title", "seo_description"] as const;
/** Phần chung của mọi tệp bài; trả câu báo lỗi, hoặc null khi đúng dạng. */
function shapeError(r: Record<string, unknown>): string | null {
  if (r.lang !== "vi" && r.lang !== "en") return "lang phải là vi hoặc en";
  for (const k of WORDS) if (!text(r[k])) return `thiếu ${k}`;
  if (r.focus !== undefined && !text(r.focus)) return "focus phải là chữ";
  if (!rows<Incoming["sections"][number]>(r.sections, (s) => (s.layer === "data" || s.layer === "model") && text(s.heading) && text(s.text))) return "sections sai dạng; máy chỉ viết lớp data và model";
  if (!rows<Incoming["faq"][number]>(r.faq, (f) => text(f.q) && text(f.a))) return "faq sai dạng";
  return null;
}
const pick = ({ lang, slug, title, summary, answer_box, sections, faq, sources, seo_title, seo_description, focus }: Omit<Incoming, "match_id" | "facts">) =>
  ({ lang, slug, title, summary, answer_box, sections: sections.map((s) => ({ layer: s.layer, heading: s.heading, text: s.text })), faq: faq.map((f) => ({ q: f.q, a: f.a })), sources, seo_title, seo_description, ...(focus && { focus }) });
const isObject = (raw: unknown): raw is Record<string, unknown> => raw !== null && typeof raw === "object" && !Array.isArray(raw);

export function parseFinance(raw: unknown): { article: IncomingFinance } | { error: string } {
  if (!isObject(raw)) return { error: "tệp không phải một đối tượng JSON" };
  if (raw.kind !== "finance") return { error: "kind phải là finance" };
  if (!text(raw.topic) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw.topic) || raw.topic.length > 80) return { error: "topic phải là chữ thường không dấu, gạch nối" };
  const wrong = shapeError(raw);
  if (wrong) return { error: wrong };
  if (!Array.isArray(raw.facts) || !raw.facts.every(text)) return { error: "facts của bài tài chính là danh sách mã, không phải số gõ tay" };
  return { article: { kind: "finance", topic: raw.topic, facts: [...raw.facts], ...pick(raw as unknown as Incoming) } };
}

/** Đọc tệp bài: sai hình dạng thì trả lời rõ sai ở đâu, không đoán. */
export function parseIncoming(raw: unknown): { article: Incoming } | { error: string } {
  if (!isObject(raw)) return { error: "tệp không phải một đối tượng JSON" };
  if (!Number.isInteger(raw.match_id) || (raw.match_id as number) <= 0) return { error: "thiếu match_id" };
  const wrong = shapeError(raw);
  if (wrong) return { error: wrong };
  if (!rows<Incoming["facts"][number]>(raw.facts, (f) => text(f.label) && text(f.value))) return { error: "facts sai dạng" };
  const a = raw as unknown as Incoming;
  return { article: { match_id: a.match_id, facts: a.facts.map((f) => ({ label: f.label, value: f.value })), ...pick(a) } };
}

export const toDraft = (a: Incoming, author_id: number, competition_id: number | null): Draft => ({
  id: null, translation_group: null, lang: a.lang, kind: "preview", slug: a.slug, title: a.title, summary: a.summary, answer_box: a.answer_box, cover: null, sections: a.sections, facts: a.facts, faq: a.faq,
  sources: a.sources, seo_title: a.seo_title, seo_description: a.seo_description, focus: a.focus ?? "", noindex: false, author_id, competition_id, team_id: null, match_id: a.match_id, origin: "machine",
});

export type GateInput = {
  /** Số của trang cho trận này, đúng ngôn ngữ của bài (`/goi-y-du-kien`). */
  views: SiteView[];
  /** Trận có bản dự đoán Radar AI đã khoá. */
  locked: boolean;
  kickoff_at: string; status: string;
  /** Tên hai đội của trận, để chấm bài theo chuẩn SEO, AEO/GEO. */
  pair: readonly [string, string];
  names: string[]; published: string[]; now: number;
};
export type Verdict = { ok: boolean; problems: string[]; report: Report };

export function gate(draft: Draft, g: GateInput): Verdict {
  const problems: string[] = [];
  if (g.status !== "scheduled") problems.push(`trận ở trạng thái ${g.status}, không còn nhận bài nhận định`);
  else if (Date.parse(g.kickoff_at) - g.now < LEAD_HOURS * 3_600_000) problems.push(`còn dưới ${LEAD_HOURS} giờ tới giờ bóng lăn`);
  const report = checkDraft(draft, g.names, g.published);
  for (const e of report.errors) problems.push(`${e.where}: ${e.message}`);
  const facts = draft.facts.filter((f) => f.label.trim() || f.value.trim());
  if (facts.length < MIN_FACTS) problems.push(`bảng dữ kiện mới có ${facts.length} dòng, cần ít nhất ${MIN_FACTS}`);
  factStates(facts, g.views, draft.lang).forEach((s, i) => {
    const f = facts[i]!, line = `Dữ kiện "${f.label}" = "${f.value}"`;
    if (s.state === "drift") problems.push(`${line}: trang là "${s.now}"`);
    else if (s.state === "off") problems.push(`${line}: ${s.why}`);
    else if (s.state !== "match") problems.push(`${line}: máy không đối chiếu được trọn dòng này với trang; viết lại theo nhãn trang hiểu hoặc bỏ`);
  });
  if (g.locked && !facts.some((f) => /radar (ai|index)/i.test(f.label))) problems.push("trận đã có dự đoán khoá mà bảng dữ kiện không có dòng Radar AI nào");
  if (!g.locked && draft.sections.some((s) => s.layer === "model")) problems.push("trận chưa có dự đoán khoá: bài chưa được có phần lớp mô hình");
  return finish(draft, report, problems, g.pair, g.now);
}

/** Bài máy soạn lên web không qua người duyệt, nên phải đạt chuẩn chứ không chỉ "không lỗi". Chung cho mọi loại bài. */
function finish(draft: Draft, report: Report, problems: string[], pair: readonly [string, string] | null, now: number): Verdict {
  if (draft.faq.filter((f) => f.q.trim() && f.a.trim()).length < MIN_FAQ) problems.push(`cần ít nhất ${MIN_FAQ} câu hỏi đáp`);
  for (const w of report.warnings) if (w.where === "Giọng văn" || w.where === "Cách gọi") problems.push(`${w.where}: ${w.message}`);
  const score = scoreFor(draft, report, { pair, author: "Ban biên tập", clash: null });
  if (score.total < GOOD) problems.push(`điểm chuẩn bài ${score.total}/100, cần từ ${GOOD}. Việc nên sửa trước: ${score.checks.filter((c) => c.state !== "pass").sort((a, b) => b.gain - a.gain).slice(0, 3).map((c) => c.fix).join(" | ")}`);
  return { ok: problems.length === 0, problems, report: { ...report, checked_at: new Date(now).toISOString(), score: pointsOf(score) } };
}

/** Cổng cho bài tài chính: bảng dữ kiện do máy dựng từ mã nên luôn khớp trang; cổng soát số trong câu chữ, độ mới của số và nguồn phải dẫn. */
export function gateFinance(a: IncomingFinance, site: FinanceSite, names: string[], published: string[]): Verdict & { draft: Draft } {
  const { facts, problems } = buildFinanceFacts(a.facts, a.lang, site);
  const draft: Draft = { ...toDraft({ ...a, match_id: 0, facts: facts.map(({ label, value }) => ({ label, value })) }, 1, null), kind: "finance", match_id: null };
  const report = checkDraft(draft, names, published);
  for (const e of report.errors) problems.push(`${e.where}: ${e.message}`);
  if (facts.length < MIN_FACTS) problems.push(`bảng dữ kiện mới có ${facts.length} dòng, cần ít nhất ${MIN_FACTS}`);
  if (new Set(facts.map((f) => f.label)).size < facts.length) problems.push("bảng dữ kiện có dòng trùng");
  if (draft.sections.some((s) => s.layer === "model") && !facts.some((f) => f.radar)) problems.push("bài có phần Radar AI mà bảng dữ kiện không có dòng Radar AI nào");
  // Điều khoản của nguồn đòi ghi tên ở mọi nơi hiện số; trang bài dựa vào danh sách này để in câu ghi nguồn bắt buộc.
  const cited = draft.sources.split("\n").map((l) => l.split("|")[0]!.trim());
  for (const s of new Set(facts.flatMap((f) => f.sources))) if (!cited.includes(s)) problems.push(`thiếu nguồn "${s}" trong danh sách nguồn`);
  return { ...finish(draft, report, problems, null, site.now), draft };
}

/** Tham số cho hàm `article_machine_submit`. Cơ sở dữ liệu tự gắn tác giả, giải, cặp ngôn ngữ và dấu máy soạn. */
export const machinePayload = (draft: Draft, report: Report) => toPayload(draft, report);
export const financePayload = (topic: string, draft: Draft, report: Report) => ({ ...toPayload(draft, report), topic });
