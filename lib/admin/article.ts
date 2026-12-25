import { checkArticle, type ArticleBody, type Lang, type Layer, type Rejection } from "../article-check.ts";

/** Trang quản trị: hình dạng bản nháp, đổi qua lại với hàng trong CSDL, và bộ kiểm chặn đăng. Hàm thuần. */
export type Kind = "preview" | "recap" | "analysis" | "explainer" | "finance";
export type Status = "draft" | "submitted" | "changes_requested" | "approved" | "published" | "withdrawn";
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
  /** Mỗi phần: lớp, tiêu đề, và thân bài; các đoạn cách nhau một dòng trống. */
  sections: { layer: Layer; heading: string; text: string }[];
  /** Bảng dữ kiện: mọi con số trong bài phải có ở đây. */
  facts: { label: string; value: string }[];
  faq: { q: string; a: string }[];
  /** Mỗi dòng một nguồn: "Tên nguồn | https://…". */
  sources: string;
  seo_title: string;
  seo_description: string;
  noindex: boolean;
  author_id: number | null;
  /** Bài gắn với giải, đội, trận nào: để hiện bài ở trang của chúng. Để trống thì bài chỉ nằm ở danh sách bài. */
  competition_id: number | null;
  team_id: number | null;
  match_id: number | null;
};

export const KINDS: Record<Kind, string> = { preview: "Nhận định trước trận", recap: "Tường thuật sau trận", analysis: "Phân tích", explainer: "Giải thích", finance: "Tài chính" };
export const LAYERS: Record<Layer, string> = { data: "Số liệu", model: "Radar AI", mystic: "Huyền học" };
export const STATUSES: Record<Status, string> = { draft: "Nháp", submitted: "Chờ duyệt", changes_requested: "Cần sửa", approved: "Đã duyệt", published: "Đã đăng", withdrawn: "Đã gỡ" };

export const emptyDraft = (): Draft => ({
  id: null, translation_group: null, lang: "vi", kind: "analysis", slug: "", title: "", summary: "", answer_box: "",
  sections: [{ layer: "data", heading: "", text: "" }], facts: [], faq: [], sources: "", seo_title: "", seo_description: "", noindex: false, author_id: null, competition_id: null, team_id: null, match_id: null,
});

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
const filled = <T extends Record<string, string>>(rows: T[]) => rows.filter((r) => Object.values(r).some((v) => v.trim()));

export function bodyOf(d: Draft): ArticleBody {
  return {
    answer_box: d.answer_box.trim(),
    sections: d.sections.filter((s) => s.heading.trim() || s.text.trim()).map((s) => ({ layer: s.layer, heading: s.heading.trim(), paragraphs: paragraphs(s.text) })),
    key_numbers: filled(d.facts).map((f, i) => ({ label: f.label.trim(), value: f.value.trim(), fact_path: `facts.${i}` })),
    faq: filled(d.faq).map((f) => ({ q: f.q.trim(), a: f.a.trim() })),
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

/** Tham số gửi cho hàm `article_save`. */
export function toPayload(d: Draft, report: Report) {
  return {
    translation_group: d.translation_group, lang: d.lang, kind: d.kind, slug: d.slug.trim(), title: d.title.trim(), summary: d.summary.trim(), body: bodyOf(d), sources: sourcesOf(d.sources).sources,
    seo_title: d.seo_title.trim(), seo_description: d.seo_description.trim(), noindex: d.noindex, author_id: d.author_id, competition_id: d.competition_id, team_id: d.team_id, match_id: d.match_id, check_report: report,
  };
}

type Row = { id: number; translation_group: string; lang: Lang; kind: Kind; slug: string; title: string; summary: string; body: ArticleBody; sources: Source[]; seo_title: string; seo_description: string; noindex: boolean; author_id: number; competition_id?: number | null; team_id?: number | null; match_id?: number | null };
export function fromRow(r: Row): Draft {
  return {
    id: r.id, translation_group: r.translation_group, lang: r.lang, kind: r.kind, slug: r.slug, title: r.title, summary: r.summary, answer_box: r.body.answer_box ?? "",
    sections: (r.body.sections ?? []).map((s) => ({ layer: s.layer, heading: s.heading, text: s.paragraphs.join("\n\n") })),
    facts: (r.body.key_numbers ?? []).map((k) => ({ label: k.label, value: k.value })), faq: r.body.faq ?? [],
    sources: (r.sources ?? []).map((s) => `${s.name} | ${s.url}`).join("\n"), seo_title: r.seo_title, seo_description: r.seo_description, noindex: r.noindex, author_id: r.author_id, competition_id: r.competition_id ?? null, team_id: r.team_id ?? null, match_id: r.match_id ?? null,
  };
}

/** Toàn văn một bài, để so trùng với bài đang soạn. */
export const fullText = (title: string, body: ArticleBody) =>
  [title, body.answer_box, ...body.sections.flatMap((s) => [s.heading, ...s.paragraphs]), ...body.key_numbers.map((k) => k.label), ...body.faq.flatMap((f) => [f.q, f.a])].join("\n");

export type Finding = { where: string; message: string };
export type Report = { errors: Finding[]; warnings: Finding[]; checked_at?: string };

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
/** Bài người viết tay: tên riêng và "dữ kiện riêng của Lucas" chỉ nhắc, không chặn; các luật còn lại chặn đăng. */
const SOFT = new Set<Rejection["rule"]>(["name", "no_lucas_fact"]);

/** Bộ kiểm chặn đăng: luật của `checkArticle` cộng các trường bắt buộc. `names`: tên đội, giải, thuật ngữ được phép; `published`: toàn văn bài đã đăng cùng ngôn ngữ. */
export function checkDraft(d: Draft, names: string[], published: string[]): Report {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  const need = (ok: boolean, where: string, message: string) => { if (!ok) errors.push({ where, message }); };
  const body = bodyOf(d);
  need(d.title.trim().length >= 10, "Tiêu đề", "Tiêu đề cần ít nhất 10 ký tự.");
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
  const facts = { facts: body.key_numbers.map((k) => k.value), mystic: hasMystic ? ["khối huyền học"] : [] };
  for (const r of checkArticle({ title: d.title, body, facts, lang: d.lang, glossary: names, published, min_words: MIN_WORDS[d.kind], max_overlap: 0.3 })) {
    (SOFT.has(r.rule) ? warnings : errors).push({ where: place(r.where), message: TELL[r.rule](r.detail) });
  }
  return { errors, warnings };
}

/** Các bước chuyển trạng thái một vai trò được bấm; CSDL vẫn kiểm lại. */
export function nextSteps(status: Status, role: Role, mine: boolean): { to: Status; label: string; strong: boolean }[] {
  const lead = role === "owner" || role === "editor";
  const canSubmit = lead || (role === "writer" && mine);
  const steps: { to: Status; label: string; strong: boolean; ok: boolean }[] = [];
  if (status === "draft" || status === "changes_requested") steps.push({ to: "submitted", label: "Gửi duyệt", strong: false, ok: canSubmit });
  if (status === "submitted") steps.push({ to: "approved", label: "Duyệt", strong: true, ok: role === "owner" || (role === "editor" && !mine) }, { to: "changes_requested", label: "Yêu cầu sửa", strong: true, ok: lead });
  if (status === "approved") steps.push({ to: "published", label: "Đăng bài", strong: true, ok: lead }, { to: "changes_requested", label: "Trả lại để sửa", strong: true, ok: lead });
  if (status === "published") steps.push({ to: "withdrawn", label: "Gỡ bài", strong: true, ok: lead });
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

/** Một câu trả lời thẳng: người đọc đã thấy bài chưa, và còn thiếu bước nào. */
export function visibility(status: Status): { live: boolean; text: string } {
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
