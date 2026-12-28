import { blockText, chartRows, inlineText, mapRuns, parseBlock, plainBody, readImage, runsOf, splitBlocks, writeBlock, type ImageFigure } from "../rich.ts";
import { canLive, fragileWord, LIVE_TEAMS_MAX, liveRefs, readRef, type LiveTag } from "../live-facts.ts";
import { checkArticle, fullDates, strayNumbers, type ArticleBody, type Lang, type Layer, type Rejection } from "../article-check.ts";

/** Trang quản trị: hình dạng bản nháp, đổi qua lại với hàng trong CSDL, và bộ kiểm chặn đăng. Hàm thuần. */
export type Kind = "preview" | "recap" | "analysis" | "explainer" | "finance";
export type Status = "draft" | "submitted" | "changes_requested" | "approved" | "published" | "withdrawn";
/** Cách đưa bản sửa của bài đang đăng lên web. */
export type EditKind = "typo" | "update" | "correction";
export type Role = "owner" | "editor" | "writer" | "data";

export type Draft = {
  id: number | null;
  translation_group: string | null;
  lang: Lang;
  kind: Kind;
  slug: string;
  title: string;
  summary: string;
  answer_box: string;
  /** Ảnh bìa; không có thì trang dùng hình của trận. */
  cover: ImageFigure | null;
  /** Mỗi phần: lớp, tiêu đề, và thân bài; các đoạn cách nhau một dòng trống, định dạng theo `lib/rich.ts`. */
  sections: { layer: Layer; heading: string; text: string }[];
  /** Bảng dữ kiện: mọi con số trong bài phải có ở đây. */
  facts: { label: string; value: string; /** Số sống: chỉ ở bài giải thích. */ live?: LiveTag }[];
  faq: { q: string; a: string }[];
  /** Mỗi dòng một nguồn: "Tên nguồn | https://…". */
  sources: string;
  seo_title: string;
  seo_description: string;
  /** Câu tìm kiếm chính. Bài gắn trận để trống thì lấy tên hai đội. */
  focus: string;
  noindex: boolean;
  author_id: number | null;
  /** Bài gắn với giải, đội, trận nào: để hiện bài ở trang của chúng. Để trống thì bài chỉ nằm ở danh sách bài. */
  competition_id: number | null;
  team_id: number | null;
  match_id: number | null;
  /** Bài do máy soạn: giữ dấu này qua mọi lần sửa, người đọc có quyền biết. */
  origin?: "machine";
};

export const KINDS: Record<Kind, string> = { preview: "Nhận định trước trận", recap: "Tường thuật sau trận", analysis: "Phân tích", explainer: "Giải thích", finance: "Tài chính" };
export const LAYERS: Record<Layer, string> = { data: "Số liệu", model: "Radar AI", mystic: "Huyền học" };
export const STATUSES: Record<Status, string> = { draft: "Nháp", submitted: "Chờ duyệt", changes_requested: "Cần sửa", approved: "Đã duyệt", published: "Đã đăng", withdrawn: "Đã gỡ" };

export const EDIT_KINDS: Record<EditKind, { label: string; hint: string }> = {
  typo: { label: "Lỗi chữ", hint: "Chính tả, dấu câu, câu lủng củng. Ngày cập nhật giữ nguyên." },
  update: { label: "Bổ sung", hint: "Thêm hoặc làm mới thông tin, không có gì từng sai. Ngày cập nhật đổi." },
  correction: { label: "Đính chính", hint: "Bài từng nói sai. Dòng ghi chú hiện công khai ở bài." },
};

export const emptyDraft = (): Draft => ({
  id: null, translation_group: null, lang: "vi", kind: "analysis", slug: "", title: "", summary: "", answer_box: "", cover: null,
  sections: [{ layer: "data", heading: "", text: "" }], facts: [], faq: [], sources: "", seo_title: "", seo_description: "", focus: "", noindex: false, author_id: null, competition_id: null, team_id: null, match_id: null,
});

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

const filled = <T extends Record<string, string>>(rows: T[]) => rows.filter((r) => Object.values(r).some((v) => v.trim()));

export function bodyOf(d: Draft): ArticleBody {
  return {
    answer_box: d.answer_box.trim(),
    sections: d.sections.filter((s) => s.heading.trim() || s.text.trim()).map((s) => ({ layer: s.layer, heading: s.heading.trim(), paragraphs: splitBlocks(s.text) })),
    key_numbers: d.facts.filter((f) => f.label.trim() || f.value.trim()).map((f, i) => ({ label: f.label.trim(), value: f.value.trim(), fact_path: `facts.${i}`, ...(f.live && { live: f.live }) })),
    faq: filled(d.faq).map((f) => ({ q: f.q.trim(), a: f.a.trim() })),
    ...(d.focus.trim() && { focus: d.focus.trim() }),
    ...(d.cover && { cover: d.cover }),
    ...(d.origin === "machine" && { origin: "machine" as const }),
  };
}

export type Source = { name: string; url: string };
export function sourcesOf(text: string): { sources: Source[]; bad: string[] } {
  const sources: Source[] = [];
  const bad: string[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [name, url] = line.split("|").map((x) => x.trim());
    if (name && url && /^https:\/\/[^\s]+$/.test(url)) sources.push({ name, url });
    else bad.push(line);
  }
  return { sources, bad };
}

/** Tham số gửi cho hàm `article_save` và `article_edit_save`. `base`: mã lần lưu cuối người viết đã thấy, để không đè lên bản người khác vừa lưu; bỏ trống khi tạo bài. */
export function toPayload(d: Draft, report: Report, base?: number | null) {
  return {
    ...(base !== undefined && { base_revision: base }),
    translation_group: d.translation_group, lang: d.lang, kind: d.kind, slug: d.slug.trim(), title: d.title.trim(), summary: d.summary.trim(), body: bodyOf(d), sources: sourcesOf(d.sources).sources,
    seo_title: d.seo_title.trim(), seo_description: d.seo_description.trim(), noindex: d.noindex, author_id: d.author_id, competition_id: d.competition_id, team_id: d.team_id, match_id: d.match_id, check_report: report,
  };
}

export type Row = { id: number; translation_group: string; lang: Lang; kind: Kind; slug: string; title: string; summary: string; body: ArticleBody; sources: Source[]; seo_title: string; seo_description: string; noindex: boolean; author_id: number; competition_id?: number | null; team_id?: number | null; match_id?: number | null };
export function fromRow(r: Row): Draft {
  return {
    id: r.id, translation_group: r.translation_group, lang: r.lang, kind: r.kind, slug: r.slug, title: r.title, summary: r.summary, answer_box: r.body.answer_box ?? "", cover: readImage(r.body.cover),
    sections: (r.body.sections ?? []).map((s) => ({ layer: s.layer, heading: s.heading, text: s.paragraphs.join("\n\n") })),
    facts: (r.body.key_numbers ?? []).map((k) => ({ label: k.label, value: k.value, ...(k.live && { live: k.live }) })), faq: r.body.faq ?? [],
    sources: (r.sources ?? []).map((s) => `${s.name} | ${s.url}`).join("\n"), seo_title: r.seo_title, seo_description: r.seo_description, focus: r.body.focus ?? "", noindex: r.noindex, author_id: r.author_id, competition_id: r.competition_id ?? null, team_id: r.team_id ?? null, match_id: r.match_id ?? null,
    ...(r.body.origin === "machine" && { origin: "machine" as const }),
  };
}

/** Toàn văn một bài, để so trùng với bài đang soạn. */
export const fullText = (title: string, raw: ArticleBody) => textOf(title, plainBody(raw));
const textOf = (title: string, body: ArticleBody) =>
  [title, body.answer_box, ...body.sections.flatMap((s) => [s.heading, ...s.paragraphs]), ...body.key_numbers.map((k) => k.label), ...body.faq.flatMap((f) => [f.q, f.a])].join("\n");

export type Finding = { where: string; message: string };
export type Report = { errors: Finding[]; warnings: Finding[]; checked_at?: string; /** Điểm chuẩn SEO, AEO/GEO lúc lưu (`lib/admin/score.ts`). */ score?: { total: number; seo: number; aeo: number; trust: number } };

const MIN_WORDS: Record<Kind, number> = { preview: 250, recap: 250, analysis: 400, explainer: 400, finance: 300 };
const WHERE: [RegExp, string][] = [[/^title/, "Tiêu đề"], [/^answer_box/, "Hộp trả lời"], [/^sections\[(\d+)\]/, "Phần $"], [/^key_numbers\[(\d+)\]/, "Dữ kiện $"], [/^key_numbers$/, "Bảng dữ kiện"], [/^faq\[(\d+)\]/, "Hỏi đáp $"], [/^published/, "Bài đã đăng"], [/^body/, "Toàn bài"]];
const place = (where: string) => {
  for (const [re, label] of WHERE) {
    const m = where.match(re);
    if (m) return label.replace("$", m[1] ? String(Number(m[1]) + 1) : "");
  }
  return where;
};
const TELL: Record<Rejection["rule"], (detail: string) => string> = {
  number: (d) => `Con số "${d}" chưa có trong bảng dữ kiện.`,
  name: (d) => `Tên riêng "${d}" không có trong danh sách đội, giải, thuật ngữ. Kiểm lại chính tả.`,
  banned_word: (d) => `Có cụm từ cấm: "${d}".`,
  too_short: (d) => `Bài còn ngắn: ${d}.`,
  no_lucas_fact: () => "Bài chưa có dữ kiện riêng của trang (Radar Index, xác suất).",
  duplicate: (d) => `Bài ${d} với một bài đã đăng.`,
  mystic_layer: (d) => `Nội dung huyền học phải nằm trong phần gắn lớp Huyền học (${d}).`,
};
/** Cụm văn mẫu: đúng ngữ pháp nhưng không nói gì về trận đấu hay con số. */
export const CLICHES: Record<Lang, string[]> = {
  vi: ["hứa hẹn sẽ", "không thể bỏ lỡ", "màn so tài đỉnh cao", "mãn nhãn", "hãy cùng", "trong bài viết này", "tóm lại", "nhìn chung", "đáng chờ đợi", "kịch tính đến phút cuối"],
  en: ["delve", "in conclusion", "in this article", "promises to be", "must-watch", "look no further", "a testament to", "when it comes to", "mouth-watering", "it remains to be seen"],
};
/** Tên hạ tầng không có nghĩa gì với người đọc. */
const INTERNAL = ["supabase", "cloudflare", "migration", "lucas index", "lucas sport"];

/** Nhắc về cách viết. Không chấm điểm tổng: điểm hình thức cao không có nghĩa là bài có ích hay sẽ được lập chỉ mục. */
function styleNotes(d: Draft, body: ArticleBody): Finding[] {
  const out: Finding[] = [];
  const text = ` ${[d.title, d.summary, body.answer_box, ...body.sections.flatMap((s) => [s.heading, ...s.paragraphs]), ...body.faq.flatMap((f) => [f.q, f.a])].join(" \n ").normalize("NFC").toLowerCase()} `;
  const has = (phrase: string) => new RegExp(`(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, "u").test(text);
  const stale = CLICHES[d.lang].filter(has);
  if (stale.length > 0) out.push({ where: "Giọng văn", message: `Cụm văn mẫu: ${stale.map((x) => `"${x}"`).join(", ")}. Thay bằng một điều cụ thể.` });
  const inner = INTERNAL.filter(has);
  if (inner.length > 0) out.push({ where: "Tên nội bộ", message: `Bỏ tên nội bộ: ${inner.join(", ")}.` });
  if (d.lang === "vi" && has("mô hình")) out.push({ where: "Cách gọi", message: "Trên trang, hệ thống dự báo gọi là Radar AI, không gọi là mô hình." });
  if (d.lang === "en" && /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/u.test(text)) out.push({ where: "Bản tiếng Anh", message: "Còn chữ tiếng Việt trong bài." });
  const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
  body.sections.forEach((s, i) => s.paragraphs.forEach((p, j) => { if (count(p) > 120) out.push({ where: `Phần ${i + 1}, đoạn ${j + 1}`, message: `Đoạn dài ${count(p)} từ; tách ra để đọc trên điện thoại.` }); }));
  if (count(body.answer_box) > 80) out.push({ where: "Hộp trả lời", message: `Dài ${count(body.answer_box)} từ. Dưới 80 từ thì dễ được trích nguyên câu.` });
  return out;
}

/** Bài người viết tay: tên riêng và "dữ kiện riêng của Lucas" chỉ nhắc, không chặn; các luật còn lại chặn đăng. */
const SOFT = new Set<Rejection["rule"]>(["name", "no_lucas_fact"]);

/** Gộp các nhắc trùng lời vào một dòng: một tên lặp hai mươi lần chỉ là một việc phải xem. */
export function groupFindings(list: Finding[]): Finding[] {
  const by = new Map<string, Set<string>>();
  for (const f of list) by.set(f.message, (by.get(f.message) ?? new Set()).add(f.where));
  return [...by].map(([message, where]) => ({ message, where: where.size > 3 ? `${[...where].slice(0, 3).join(", ")} và ${where.size - 3} chỗ khác` : [...where].join(", ") }));
}

/** Con số gắn vào dòng không còn trong bảng, biểu đồ không vẽ được, ảnh thiếu mô tả hay nguồn: chặn đăng, vì người đọc sẽ thấy chỗ trống. */
function richErrors(raw: ArticleBody, lang: Lang): Finding[] {
  const out: Finding[] = [], facts = raw.key_numbers;
  const lost = (runs: ReturnType<typeof runsOf>, where: string) => {
    for (const r of runs) if (r.fact && inlineText(`{{${r.fact}}}`, facts) === "") out.push({ where, message: `Con số gắn với "${r.fact}" không còn trong bảng dữ kiện, hoặc dòng đó chưa có giá trị.` });
  };
  const photo = (f: ImageFigure, where: string) => {
    if (f.alt.length < 10) out.push({ where, message: "Ảnh cần mô tả nội dung, ít nhất 10 ký tự." });
    if (f.credit === "") out.push({ where, message: "Ảnh cần ghi người chụp hoặc nơi giữ quyền." });
    if (f.rights !== "own" && f.source === "") out.push({ where, message: "Ảnh không phải của mình cần đường dẫn tới nơi ghi giấy phép." });
  };
  lost(runsOf(raw.answer_box), "Hộp trả lời");
  raw.sections.forEach((s, i) => s.paragraphs.forEach((p) => {
    const where = `Phần ${i + 1}`, b = parseBlock(p);
    lost(runsOf(p), where);
    if (b.type === "broken") out.push({ where, message: "Có một hình hỏng. Bỏ hình đó rồi chèn lại." });
    if (b.type !== "figure") return;
    if (b.figure.kind === "chart") {
      const drawn = chartRows(b.figure.facts, facts, lang);
      if ("problem" in drawn) out.push({ where, message: drawn.problem });
      if (b.figure.title.length < 10) out.push({ where, message: "Biểu đồ cần tiêu đề nói điều nó cho thấy, ít nhất 10 ký tự." });
    }
    if (b.figure.kind === "image") photo(b.figure, where);
    if (b.figure.kind === "quote" && (b.figure.who === "" || b.figure.source === "")) out.push({ where, message: "Lời trích cần tên người nói và đường dẫn tới nơi đã đăng." });
    if (b.figure.kind === "video" && b.figure.title.length < 10) out.push({ where, message: "Video cần tên nói rõ nội dung, ít nhất 10 ký tự." });
    if (b.figure.kind === "table" && b.figure.title.length < 10) out.push({ where, message: "Bảng cần tiêu đề nói bảng so sánh điều gì, ít nhất 10 ký tự." });
  }));
  if (raw.cover) photo(raw.cover, "Ảnh bìa");
  return out;
}

/**
 * Luật của số sống. Số chỉ đổi theo ở chỗ đã gắn với bảng; gõ tay vào tiêu đề, hỏi đáp hay câu văn thì mai kia sai mà không ai hay, nên chặn.
 * Câu so sánh ("cao hơn", "tăng") cạnh số sống chỉ nhắc: người viết quyết định, vì có câu vẫn đúng dù số đổi.
 */
function liveNotes(d: Draft, raw: ArticleBody): { errors: Finding[]; warnings: Finding[] } {
  const errors: Finding[] = [], warnings: Finding[] = [], live = raw.key_numbers.filter((k) => k.live);
  if (live.length === 0) return { errors, warnings };
  raw.key_numbers.forEach((k, i) => {
    if (!k.live) return;
    const where = `Dữ kiện ${i + 1}`;
    if (!canLive(d.kind)) errors.push({ where, message: "Số tự cập nhật chỉ dùng cho bài giải thích. Bài loại này ghi số của lúc viết: bỏ dòng này rồi thêm lại số thường." });
    else if (!readRef(k.live.ref)) errors.push({ where, message: "Mã của số tự cập nhật không đọc được. Bỏ dòng này rồi chọn lại." });
    if (fullDates(k.label).length > 0) errors.push({ where, message: "Nhãn của số tự cập nhật không ghi ngày: trang tự ghi ngày của số bên dưới nhãn." });
  });
  const teams = new Set(liveRefs(live).flatMap((r) => { const x = readRef(r); return x?.on === "team" ? [x.slug] : []; }));
  if (teams.size > LIVE_TEAMS_MAX) errors.push({ where: "Bảng dữ kiện", message: `Số tự cập nhật lấy của tối đa ${LIVE_TEAMS_MAX} đội trong một bài.` });

  const names = new Set(live.map((k) => k.label)), fixed = raw.key_numbers.filter((k) => !k.live).map((k) => k.value), all = raw.key_numbers.map((k) => k.value), labels = raw.key_numbers.map((k) => k.label);
  // Số thường đã gắn thì bỏ đi, số sống thay bằng một ký tự giữ chỗ: phần còn lại là chữ gõ tay.
  const typed = (s: string) => {
    const b = mapRuns(parseBlock(s), (runs) => runs.map((r) => (r.fact ? { text: names.has(r.fact) ? "\uE000" : " " } : r)));
    return b.type === "broken" ? "" : blockText(writeBlock(b), []);
  };
  const spots: [string, string][] = [
    ["Tiêu đề", d.title], ["Tóm tắt", d.summary], ["Tiêu đề SEO", d.seo_title], ["Mô tả SEO", d.seo_description], ["Hộp trả lời", typed(raw.answer_box)],
    ...raw.sections.flatMap((s, i) => [s.heading, ...s.paragraphs.map(typed)].map((t): [string, string] => [`Phần ${i + 1}`, t])),
    ...raw.faq.flatMap((f, i) => [f.q, f.a].map((t): [string, string] => [`Hỏi đáp ${i + 1}`, t])),
  ];
  for (const [where, original] of spots) {
    const text = original.normalize("NFC"), known = strayNumbers(text, all, labels).map((s) => s.from);
    for (const s of strayNumbers(text, fixed, labels)) if (!known.includes(s.from)) errors.push({ where, message: `Số "${text.slice(s.from, s.to).trim()}" tự cập nhật ở chỗ khác nhưng gõ tay ở đây nên sẽ cũ. ${/^(Hộp|Phần)/.test(where) ? "Gắn nó với bảng dữ kiện." : "Ở mục này hãy viết không kèm số, hoặc thêm một dòng số thường có ghi ngày."}` });
    const word = fragileWord(text, d.lang);
    if (word) warnings.push({ where, message: `Câu có số tự cập nhật đi cùng "${word}". Số đổi thì câu có thể sai: viết câu đúng với mọi giá trị, hoặc dùng số thường có ghi ngày.` });
  }
  return { errors, warnings };
}

/** Bộ kiểm chặn đăng: luật của `checkArticle` cộng các trường bắt buộc. `names`: tên đội, giải, thuật ngữ được phép; `published`: toàn văn bài đã đăng cùng ngôn ngữ. */
export function checkDraft(d: Draft, names: string[], published: string[]): Report {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  const need = (ok: boolean, where: string, message: string) => { if (!ok) errors.push({ where, message }); };
  // Bộ kiểm đọc đúng chữ người đọc sẽ thấy: ký hiệu định dạng đã bỏ, con số đã gắn đã thay bằng số trong bảng.
  const raw = bodyOf(d), body = plainBody(raw);
  const live = liveNotes(d, raw);
  errors.push(...richErrors(raw, d.lang), ...live.errors);
  warnings.push(...live.warnings);
  need(d.title.trim().length >= 10, "Tiêu đề", "Tiêu đề cần ít nhất 10 ký tự.");
  need(!/[:–—-]\s*$/.test(d.title), "Tiêu đề", "Tiêu đề còn dở dang: viết nốt điều bài muốn nói sau dấu cuối.");
  need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug.trim()), "Đường dẫn", "Đường dẫn chỉ gồm chữ thường không dấu, số và gạch nối.");
  need(d.summary.trim().length >= 40, "Tóm tắt", "Tóm tắt cần ít nhất 40 ký tự.");
  need(body.answer_box.length >= 40, "Hộp trả lời", "Hộp trả lời cần ít nhất 40 ký tự: câu trả lời ngắn cho câu hỏi chính của bài.");
  need(body.sections.length > 0 && body.sections.every((s) => s.heading && s.paragraphs.length > 0), "Thân bài", "Mỗi phần cần tiêu đề và ít nhất một đoạn.");
  need(d.seo_title.trim().length >= 20 && d.seo_title.trim().length <= 65, "Tiêu đề SEO", "Tiêu đề SEO dài 20–65 ký tự.");
  need(d.seo_description.trim().length >= 70 && d.seo_description.trim().length <= 160, "Mô tả SEO", "Mô tả SEO dài 70–160 ký tự.");
  need(d.author_id !== null, "Tác giả", "Chọn tác giả.");
  const { sources, bad } = sourcesOf(d.sources);
  need(sources.length > 0, "Nguồn", "Cần ít nhất một nguồn dẫn, dạng: Tên nguồn | https://…");
  need(bad.length === 0, "Nguồn", `Dòng nguồn sai dạng: ${bad.join("; ")}`);
  if (body.faq.length === 0) warnings.push({ where: "Hỏi đáp", message: "Nên có ít nhất hai câu hỏi đáp để công cụ tìm kiếm và trợ lý AI trích được." });

  const hasMystic = body.sections.some((s) => s.layer === "mystic");
  // Nhãn của số sống cũng do mã dựng, nên "2 năm" trong tên chỉ số được nhắc lại trong câu.
  // Bài tài chính do máy soạn: nhãn do mã dựng từ chính chuỗi số liệu ("Lợi suất … 2 năm, 23/12/2026") nên ngày và kỳ hạn trong nhãn cũng là dữ kiện.
  const labels = d.kind === "finance" && d.origin === "machine" ? body.key_numbers.map((k) => k.label) : body.key_numbers.flatMap((k) => (k.live ? [k.label] : []));
  const facts = { facts: body.key_numbers.map((k) => k.value), labels, dates: labels.length > 0 ? fullDates([...labels, ...body.key_numbers.map((k) => k.value)].join(" ; ")) : [], mystic: hasMystic ? ["khối huyền học"] : [] };
  // Người viết hay gọi tắt ("Brighton" cho "Brighton & Hove Albion"): nhận từng từ trong tên. Luật này chỉ để bắt lỗi chính tả.
  const glossary = [...new Set(names.flatMap((n) => [n, ...n.split(/[\s&]+/).filter((w) => w.length >= 3)]))];
  for (const r of checkArticle({ title: d.title, body, facts, lang: d.lang, glossary, published, min_words: MIN_WORDS[d.kind], max_overlap: 0.3 })) {
    // Biểu mẫu không biết đường dẫn gốc của từng con số, nên nhận dữ kiện riêng của trang qua nhãn.
    if (r.rule === "no_lucas_fact" && body.key_numbers.some((k) => /radar (ai|index)/i.test(k.label))) continue;
    (SOFT.has(r.rule) ? warnings : errors).push({ where: place(r.where), message: TELL[r.rule](r.detail) });
  }
  return { errors, warnings: [...warnings, ...styleNotes(d, body)] };
}

/** Các bước chuyển trạng thái một vai trò được bấm; CSDL vẫn kiểm lại. */
export function nextSteps(status: Status, role: Role, mine: boolean, scheduled = false): { to: Status; label: string; strong: boolean }[] {
  const lead = role === "owner" || role === "editor";
  const canSubmit = lead || (role === "writer" && mine);
  const steps: { to: Status; label: string; strong: boolean; ok: boolean }[] = [];
  if (status === "draft" || status === "changes_requested") steps.push({ to: "submitted", label: "Gửi duyệt", strong: false, ok: canSubmit });
  if (status === "submitted") steps.push({ to: "approved", label: "Duyệt", strong: true, ok: role === "owner" || (role === "editor" && !mine) }, { to: "changes_requested", label: "Yêu cầu sửa", strong: true, ok: lead });
  if (status === "approved") steps.push({ to: "published", label: "Đăng bài", strong: true, ok: lead }, { to: "changes_requested", label: "Trả lại để sửa", strong: true, ok: lead });
  if (status === "published" && scheduled) steps.push({ to: "approved", label: "Huỷ hẹn", strong: true, ok: lead });
  else if (status === "published") steps.push({ to: "withdrawn", label: "Gỡ bài", strong: true, ok: lead });
  if (status === "withdrawn") steps.push({ to: "draft", label: "Đưa về nháp", strong: true, ok: lead });
  return steps.filter((s) => s.ok).map(({ to, label, strong }) => ({ to, label, strong }));
}

/** Thông báo của Supabase Auth bằng tiếng Việt; câu lạ thì giữ nguyên để còn tra được. Lỗi từ cơ sở dữ liệu của trang vốn đã là tiếng Việt. */
const AUTH_ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, "Email hoặc mật khẩu không đúng."],
  [/email not confirmed/i, "Email chưa được xác nhận. Mở thư xác nhận Supabase đã gửi rồi thử lại."],
  [/invalid totp|invalid.*code|code.*invalid|mfa.*verif/i, "Mã 6 số không đúng hoặc đã hết hạn. Chờ mã mới trong ứng dụng rồi nhập lại."],
  [/rate limit|too many/i, "Thử quá nhiều lần. Chờ vài phút rồi thử lại."],
  [/jwt expired|session.*(expired|missing|not found)|refresh token/i, "Phiên đăng nhập đã hết hạn. Đăng nhập lại."],
  [/failed to fetch|network|load failed/i, "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."],
  [/user.*banned/i, "Tài khoản đang bị khoá."],
];
export function errorText(message: string): string {
  return AUTH_ERRORS.find(([pattern]) => pattern.test(message))?.[1] ?? message;
}

/** Bản nháp cho ngôn ngữ kia của một bài: cùng nhóm dịch, cùng loại, tác giả và các liên kết; chữ thì người viết tự viết, không dịch máy. */
export function twinDraft(d: Draft): Draft {
  return { ...emptyDraft(), translation_group: d.translation_group, lang: d.lang === "vi" ? "en" : "vi", kind: d.kind, author_id: d.author_id, competition_id: d.competition_id, team_id: d.team_id, match_id: d.match_id, sources: d.sources, noindex: d.noindex };
}

export type MatchOption = { id: number; kickoff_at: string; home: string; away: string };
/** Nhãn một trận trong ô chọn: ngày theo giờ Việt Nam rồi hai đội. */
export const matchLabel = (m: MatchOption) => `${new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(m.kickoff_at))} · ${m.home} – ${m.away}`;
/** Khoảng tìm trận để gắn bài: 30 ngày trước và sau hôm nay. */
export function matchWindow(now = new Date(), days = 30): { from: string; to: string } {
  return { from: new Date(now.getTime() - days * 86_400_000).toISOString(), to: new Date(now.getTime() + days * 86_400_000).toISOString() };
}

/** Đường đi của một bài tới người đọc, để trang quản trị vẽ thành từng bước. "Cần sửa" quay về bước đầu. */
export const PATH: { status: Status; label: string }[] = [
  { status: "draft", label: "Soạn" }, { status: "submitted", label: "Chờ duyệt" }, { status: "approved", label: "Đã duyệt" }, { status: "published", label: "Trên web" },
];
export const pathIndex = (status: Status): number => Math.max(0, PATH.findIndex((s) => s.status === status));

/** Một câu trả lời thẳng: người đọc đã thấy bài chưa, và còn thiếu bước nào. `scheduled`: bài hẹn giờ, chuỗi giờ đã viết sẵn để hiện. */
export function visibility(status: Status, scheduled: string | null = null): { live: boolean; text: string } {
  if (status === "published" && scheduled) return { live: false, text: `Đang hẹn giờ: tự lên web lúc ${scheduled} (giờ Việt Nam). Muốn sửa thì huỷ hẹn trước.` };
  if (status === "published") return { live: true, text: "Bài đang hiện trên web. Mục Tin tức có ngay; trang chủ và trang trận hiện bài sau lần cập nhật kế tiếp (tối đa khoảng 3 giờ)." };
  const next: Record<Exclude<Status, "published">, string> = {
    draft: "Lưu nháp rồi bấm Gửi duyệt.", submitted: "Còn hai bước: Duyệt, rồi Đăng bài.", changes_requested: "Sửa theo ghi chú rồi gửi duyệt lại.",
    approved: "Còn một bước: bấm Đăng bài.", withdrawn: "Bài đã bị gỡ khỏi web.",
  };
  return { live: false, text: `Người đọc chưa thấy bài này. ${next[status]}` };
}

/** Người duyệt đọc xong thì duyệt và đăng bằng một nút; hai bước vẫn được ghi riêng trong nhật ký. */
export const canPublishNow = (status: Status, role: Role, mine: boolean) =>
  status === "submitted" && nextSteps("submitted", role, mine).some((s) => s.to === "approved") && nextSteps("approved", role, mine).some((s) => s.to === "published");
