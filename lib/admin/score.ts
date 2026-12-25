import { figuresOf, hrefsOf, plainBody } from "../rich.ts";
import { bodyOf, sourcesOf, type Draft, type Kind, type Report } from "./article.ts";

/**
 * Chấm bài theo chuẩn SEO, chuẩn AEO/GEO (dễ được máy trả lời và trợ lý AI trích) và độ tin cậy. Hàm thuần, tất định.
 * Điểm đo bài viết đã đúng chuẩn chưa. Nó không đoán Google có lập chỉ mục hay bài có lượt đọc không: đó là số đo khác, lấy từ Search Console.
 * Điểm không chặn đăng; việc chặn là của `checkDraft`.
 */
export type Group = "seo" | "aeo" | "trust";
export type State = "pass" | "part" | "miss";
export type Check = { id: string; group: Group; label: string; state: State; /** Việc phải làm; rỗng khi đã đạt. */ fix: string; /** Điểm tổng tăng thêm nếu đạt mục này. */ gain: number };
export type Points = { total: number; seo: number; aeo: number; trust: number };
export type Score = Points & { capped: boolean; checks: Check[] };
export type ScoreContext = {
  /** Hai đội của trận đã gắn. */ pair: readonly [string, string] | null;
  author: string | null; /** Bài khác đang nhắm cùng ý. */ clash: string | null;
  /** Còn lỗi chặn đăng. */ blocked: boolean; /** Bộ kiểm báo thiếu dữ kiện riêng của trang. */ noOwnFact: boolean; /** Số cụm văn mẫu bộ kiểm nhắc. */ cliches: boolean;
};

export const GROUPS: Record<Group, { label: string; share: number }> = { seo: { label: "SEO", share: 0.4 }, aeo: { label: "AEO/GEO", share: 0.4 }, trust: { label: "Tin cậy", share: 0.2 } };
export const CAP = 40;
export const GOOD = 80;
export const FAIR = 60;
export const grade = (total: number) => (total >= GOOD ? "Đạt chuẩn" : total >= FAIR ? "Khá, còn chỗ nên sửa" : "Cần bổ sung");
const WORTH: Record<State, number> = { pass: 1, part: 0.4, miss: 0 };

/** Độ dài nên có. Bài về một trận ngắn được vì khối số liệu của trận nằm ngay trong trang. */
const LENGTH: Record<Kind, number> = { preview: 400, recap: 400, finance: 500, analysis: 700, explainer: 700 };
/** Từ có trong tên nhiều đội: nhắc riêng nó thì chưa phải nhắc tới đội. */
const COMMON = new Set("fc cf afc ac as ss rc sc club united city town real sporting athletic de la va le the".split(" "));
const EMPTY_HEADINGS = new Set(["tong quan", "gioi thieu", "mo bai", "ket luan", "ket bai", "tom lai", "noi dung", "phan tich", "nhan dinh", "overview", "introduction", "conclusion", "summary", "analysis", "verdict"]);
const FILLER = new Set("la gi va cua cho voi the nao cach vi sao nhu bao nhieu mot cac nhung what is are how to the a an of in on for and why does do".split(" "));

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
/** Bỏ dấu, tách từ. Không dùng `slugify`: hàm đó cắt ngắn cho vừa đường dẫn. */
const folded = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d").split(/[^a-z0-9]+/).filter(Boolean);
const firstSentence = (s: string) => s.trim().split(/(?<=[.!?])\s+/)[0] ?? "";

/** Chủ thể của bài: mỗi phần tử là một nhóm từ, nhắc một từ trong nhóm là đã nhắc tới nó. */
export function subjectOf(d: Pick<Draft, "focus">, pair: ScoreContext["pair"]): string[][] {
  if (d.focus.trim()) {
    const all = folded(d.focus), own = all.filter((w) => !FILLER.has(w));
    return (own.length > 0 ? own : all).map((w) => [w]);
  }
  return pair ? pair.map((name) => { const all = folded(name), own = all.filter((w) => !COMMON.has(w) && w.length > 2); return own.length > 0 ? own : all; }) : [];
}

export function scoreDraft(d: Draft, ctx: ScoreContext): Score {
  const written = bodyOf(d), body = plainBody(written), vi = d.lang === "vi";
  const subject = subjectOf(d, ctx.pair);
  const share = (text: string) => { const have = new Set(folded(text)); return subject.length === 0 ? 0 : subject.filter((alt) => alt.some((w) => have.has(w))).length / subject.length; };
  const names = (text: string) => share(text) >= 0.75, touches = (text: string) => share(text) > 0;
  const text = [body.answer_box, ...body.sections.flatMap((s) => [s.heading, ...s.paragraphs]), ...body.faq.flatMap((f) => [f.q, f.a])].join("\n");
  const length = words([d.summary, text].join("\n")).length;
  const list: (Omit<Check, "gain"> & { weight: number })[] = [];
  const add = (group: Group, id: string, weight: number, label: string, state: State | boolean, fix: string) => {
    const s = state === true ? "pass" : state === false ? "miss" : state;
    list.push({ group, id, weight, label, state: s, fix: s === "pass" ? "" : fix });
  };
  const within = (n: number, low: number, high: number, near: number): State => (n >= low && n <= high ? "pass" : n >= low - near && n <= high + near && n > 0 ? "part" : "miss");

  // --- SEO ---
  const seoTitle = d.seo_title.trim(), seoText = d.seo_description.trim();
  add("seo", "focus", 2, "Rõ câu tìm kiếm chính", subject.length > 0, "Điền ô Câu tìm kiếm chính: đúng câu người đọc sẽ gõ.");
  add("seo", "title", 3, "Độ dài tiêu đề", within(d.title.trim().length, 20, 70, 15), `Tiêu đề đang ${d.title.trim().length} ký tự; nên 20–70.`);
  add("seo", "seo_title", 2, "Độ dài tiêu đề SEO", within(seoTitle.length, 30, 60, 5), `Tiêu đề SEO đang ${seoTitle.length} ký tự; nên 30–60 để không bị cắt.`);
  add("seo", "seo_text", 2, "Độ dài mô tả SEO", within(seoText.length, 110, 160, 40), `Mô tả SEO đang ${seoText.length} ký tự; nên 110–160.`);
  add("seo", "slug", 1, "Đường dẫn gọn", d.slug.trim().length > 0 && d.slug.trim().length <= 75, "Rút đường dẫn còn tối đa 75 ký tự.");
  if (subject.length > 0) {
    const what = d.focus.trim() ? "câu tìm kiếm chính" : "tên hai đội";
    add("seo", "in_title", 3, "Chủ thể trong tiêu đề SEO", names(seoTitle) ? "pass" : names(d.title) ? "part" : "miss", `Đưa ${what} vào tiêu đề SEO.`);
    add("seo", "in_text", 1, "Chủ thể trong mô tả SEO", names(seoText) ? "pass" : touches(seoText) ? "part" : "miss", `Nhắc ${what} trong mô tả SEO.`);
    add("seo", "in_slug", 1, "Chủ thể trong đường dẫn", names(d.slug), `Đường dẫn nên có ${what}. Bài đang đăng thì địa chỉ cũ tự chuyển hướng.`);
    add("seo", "in_opening", 2, "Chủ thể ngay đầu bài", names(words(`${d.summary} ${body.answer_box}`).slice(0, 120).join(" ")), `Nhắc ${what} trong tóm tắt hoặc hộp trả lời.`);
    add("seo", "in_heading", 1, "Chủ thể trong một tiêu đề phần", body.sections.some((s) => touches(s.heading)), `Ít nhất một tiêu đề phần nên nhắc tới ${what}.`);
  }
  add("seo", "length", 3, "Đủ dài để trả lời hết ý", length >= LENGTH[d.kind] ? "pass" : length >= LENGTH[d.kind] * 0.7 ? "part" : "miss", `Bài ${length} từ; loại bài này nên từ ${LENGTH[d.kind]} từ. Thêm ý mới, đừng kéo dài câu.`);
  add("seo", "sections", 2, "Chia phần", body.sections.length >= 2, "Chia thân bài thành ít nhất hai phần, mỗi phần trả lời một ý.");
  const longest = Math.max(0, ...body.sections.flatMap((s) => s.paragraphs.map((p) => words(p).length)));
  add("seo", "paragraphs", 1, "Đoạn ngắn, dễ đọc trên điện thoại", longest <= 120, `Đoạn dài nhất ${longest} từ; tách còn dưới 120.`);
  const links = [d.match_id, d.team_id, d.competition_id].filter((x) => x !== null).length;
  add("seo", "links", 2, "Liên kết tới trang trận, đội, giải", links >= 2 ? "pass" : links === 1 ? "part" : "miss", "Gắn bài với giải, đội hoặc trận để trang tự nối liên kết nội bộ.");
  const inside = hrefsOf(written).filter((h) => h.startsWith("/")).length;
  add("seo", "in_links", 1, "Liên kết nội bộ ngay trong câu chữ", inside >= 2 ? "pass" : inside === 1 ? "part" : "miss", `Đang có ${inside} liên kết tới trang khác của mình; nên có ít nhất 2. Mục "Nối trong bài" gợi ý sẵn chỗ gắn.`);
  add("seo", "visual", 1, "Có hình mang thông tin", d.match_id !== null || written.cover !== undefined || figuresOf(written).some((f) => f.kind !== "page" && f.kind !== "quote"), "Thêm một biểu đồ hoặc bảng từ dữ kiện, một chỉ số tài chính, hoặc một ảnh có nguồn.");
  add("seo", "one_topic", 2, "Không tranh ý với bài khác", ctx.clash === null, `Đang tranh ý với "${ctx.clash}". Gộp hoặc đổi góc.`);

  // --- AEO/GEO: máy trích từng khối, nên mỗi khối phải tự đứng được ---
  const box = words(body.answer_box).length, opening = firstSentence(body.answer_box);
  add("aeo", "answer", 3, "Hộp trả lời vừa cỡ để trích", within(box, 30, 80, 15), `Hộp trả lời đang ${box} từ; nên 30–80.`);
  add("aeo", "answer_alone", 3, "Câu đầu hộp trả lời tự đứng được", opening !== "" && !/^(đây|đó|nó|điều này|bài viết|trận này|this|that|it|these)(?![\p{L}])/iu.test(opening) && (subject.length === 0 || touches(opening)), "Câu đầu phải nêu tên chủ thể và trả lời luôn, không mở bằng \"Đây\", \"Trận này\".");
  if (d.kind === "explainer") add("aeo", "definition", 2, "Có câu định nghĩa", new RegExp(vi ? "(?<![\\p{L}])là(?![\\p{L}])" : "\\b(is|are|means)\\b", "iu").test(opening), "Mở hộp trả lời bằng câu định nghĩa: X là …");
  else add("aeo", "answer_number", 2, "Hộp trả lời có con số kiểm được", /\d/.test(body.answer_box), "Thêm con số chính của bài vào hộp trả lời.");
  add("aeo", "faq", 3, "Hỏi đáp", body.faq.length >= 3 ? "pass" : body.faq.length > 0 ? "part" : "miss", `Đang có ${body.faq.length} câu hỏi đáp; nên từ 3 câu người đọc thật sự hỏi.`);
  if (body.faq.length > 0) {
    const short = body.faq.filter((f) => { const n = words(f.a).length; return n < 5 || n > 70; }).length;
    add("aeo", "faq_answers", 1, "Câu đáp gọn", short === 0 ? "pass" : short < body.faq.length ? "part" : "miss", `${short} câu đáp quá ngắn hoặc quá dài; nên 5–70 từ.`);
    if (subject.length > 0) add("aeo", "faq_subject", 1, "Câu hỏi nêu rõ chủ thể", body.faq.filter((f) => touches(f.q)).length * 2 >= body.faq.length, "Ít nhất nửa số câu hỏi nên gọi tên chủ thể, vì máy trích riêng từng câu.");
  }
  const vague = body.sections.filter((s) => words(s.heading).length < 3 || EMPTY_HEADINGS.has(folded(s.heading).join(" "))).map((s) => `"${s.heading}"`);
  add("aeo", "headings", 2, "Tiêu đề phần tự đứng được", body.sections.length === 0 ? "miss" : vague.length === 0 ? "pass" : vague.length < body.sections.length ? "part" : "miss", vague.length > 0 ? `Viết lại cho rõ ý: ${vague.join(", ")}.` : "Thêm tiêu đề cho từng phần.");
  add("aeo", "facts", 2, "Bảng dữ kiện", body.key_numbers.length >= 5 ? "pass" : body.key_numbers.length > 0 ? "part" : "miss", "Bảng dữ kiện nên có từ 5 dòng; bảng là dạng máy dễ trích nhất.");
  const factual = body.sections.filter((s) => s.layer !== "mystic");
  const dry = factual.filter((s) => !/\d/.test(s.paragraphs.join(" "))).length;
  add("aeo", "numbers", 2, "Mỗi phần có số liệu", factual.length === 0 ? "miss" : dry === 0 ? "pass" : dry < factual.length ? "part" : "miss", `${dry} phần chưa có con số nào làm chứng.`);
  add("aeo", "cited", 1, "Nói rõ số lấy từ đâu ngay trong bài", (vi ? /(?<![\p{L}])(theo|của) (radar|số liệu|sports|football|ban tổ chức|premier|uefa|fifa|fed|cục|tổng cục|ngân hàng)|radar ai (cho|đánh giá|xếp|dự)/iu : /according to|radar ai (gives|rates|has|puts)|figures from/i).test(text), "Trong câu nêu số, nói số đó của ai: \"Radar AI cho…\", \"theo …\".");

  // --- Tin cậy ---
  const { sources } = sourcesOf(d.sources);
  const outside = sources.filter((s) => !/sportsfinanceradar|radarss\.workers\.dev/i.test(s.url)).length;
  add("trust", "sources", 3, "Nguồn dẫn", sources.length >= 2 && outside > 0 ? "pass" : sources.length > 0 ? "part" : "miss", "Dẫn ít nhất hai nguồn, trong đó có một nguồn ngoài trang.");
  if (d.kind !== "finance") add("trust", "own_facts", 3, "Có dữ kiện riêng của trang", !ctx.noOwnFact, "Thêm xác suất Radar AI hoặc Radar Index: thứ bài khác không có.");
  add("trust", "author", 2, "Người viết đứng tên", ctx.author === null ? "miss" : /ban biên tập|editorial/i.test(ctx.author) ? "part" : "pass", ctx.author === null ? "Chọn tác giả." : "Có người viết thật thì để người đó đứng tên thay cho Ban biên tập.");
  add("trust", "plain", 2, "Không văn mẫu", !ctx.cliches, "Bỏ các cụm văn mẫu bộ kiểm đã nhắc.");
  add("trust", "measured", 2, "Không khẳng định quá mức", !(vi ? /chắc chắn (sẽ )?(thắng|thua|hoà|vô địch|xuống hạng)|không thể thua|chắc thắng|kèo thơm|100% thắng/iu : /\b(will definitely|certain to win|can't lose|cannot lose|guaranteed)\b/i).test(`${d.title}\n${d.summary}\n${text}`), "Xác suất không phải lời hứa: đổi câu khẳng định chắc chắn thành con số.");

  const weight = (g: Group) => list.filter((c) => c.group === g).reduce((n, c) => n + c.weight, 0);
  const raw = (g: Group) => (list.filter((c) => c.group === g).reduce((n, c) => n + c.weight * WORTH[c.state], 0) / weight(g)) * 100;
  const parts = { seo: raw("seo"), aeo: raw("aeo"), trust: raw("trust") };
  const full = (Object.keys(GROUPS) as Group[]).reduce((n, g) => n + parts[g] * GROUPS[g].share, 0);
  const capped = ctx.blocked && full > CAP;
  const checks = list.map(({ weight: w, ...c }): Check => ({ ...c, gain: Math.round(((w * (1 - WORTH[c.state])) / weight(c.group)) * GROUPS[c.group].share * 1000) / 10 }));
  return { total: Math.round(capped ? CAP : full), seo: Math.round(parts.seo), aeo: Math.round(parts.aeo), trust: Math.round(parts.trust), capped, checks };
}

/** Việc nên sửa trước: tăng nhiều điểm nhất đứng đầu. */
export const nextFixes = (s: Score): Check[] => s.checks.filter((c) => c.state !== "pass").sort((a, b) => b.gain - a.gain);

/** Chấm một bài từ báo cáo của bộ kiểm. Màn soạn bài và danh sách bài cùng gọi hàm này, nên một bài chỉ có một điểm. */
export function scoreFor(d: Draft, report: Report, about: Pick<ScoreContext, "pair" | "author" | "clash">): Score {
  return scoreDraft(d, { ...about, blocked: report.errors.length > 0, noOwnFact: report.warnings.some((w) => w.message.startsWith("Bài chưa có dữ kiện riêng")), cliches: report.warnings.some((w) => w.where === "Giọng văn") });
}
export const pointsOf = ({ total, seo, aeo, trust }: Score): Points => ({ total, seo, aeo, trust });
