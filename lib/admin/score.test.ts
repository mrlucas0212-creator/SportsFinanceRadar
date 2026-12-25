import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDraft, emptyDraft, type Draft } from "./article.ts";
import { CAP, GROUPS, nextFixes, scoreDraft, scoreFor, subjectOf, type ScoreContext } from "./score.ts";

const pair = ["Everton FC", "Sunderland AFC"] as const;
const ctx: ScoreContext = { pair, author: "Nguyễn Văn A", clash: null, blocked: false, noOwnFact: false, cliches: false };
const text = (n: number, tail = "") => `${"Everton giữ bóng tốt trên sân nhà. ".repeat(n)}${tail}`;
const good = (): Draft => ({
  ...emptyDraft(), kind: "preview", match_id: 7, team_id: 1, competition_id: 1, author_id: 1, slug: "nhan-dinh-everton-sunderland-26-12-2026",
  title: "Everton – Sunderland 26/12: cửa trên mong manh", seo_title: "Nhận định Everton – Sunderland 26/12, dự đoán tỉ số",
  seo_description: "Radar AI cho Everton 41% thắng, hoà 28%, Sunderland 31%. Tỉ số dễ xảy ra nhất là 1–1. Xem phong độ và thứ hạng hai đội trước giờ đá.",
  summary: "Everton được chơi trên sân nhà nhưng Sunderland đang xếp trên.",
  answer_box: "Radar AI cho Everton 41% khả năng thắng Sunderland, hoà 28% và thua 31%. Tỉ số dễ xảy ra nhất là 1–1. Trận đá lúc 22:00 ngày 26/12 theo giờ Việt Nam trên sân của Everton.",
  sections: [{ layer: "data", heading: "Everton chỉ thua một trận sân nhà", text: Array(5).fill(text(12, "Đội có 24 điểm.")).join("\n\n") }, { layer: "model", heading: "Radar AI đọc trận này thế nào", text: "[Radar AI](/vi/cach-tinh) cho hai đội gần ngang nhau, chênh 10 điểm phần trăm; xem [Everton](/vi/doi/everton)." }],
  facts: Array.from({ length: 6 }, (_, i) => ({ label: `Dữ kiện ${i}`, value: String(i) })),
  faq: ["Everton – Sunderland đá lúc mấy giờ?", "Everton xếp thứ mấy?", "Đây có phải lời khuyên đặt cược không?"].map((q) => ({ q, a: "Câu trả lời đủ dài để đứng riêng được." })),
  sources: "football-data.org | https://www.football-data.org/\nCách tính | https://x.example/vi/cach-tinh",
});
const state = (d: Draft, id: string, c = ctx) => scoreDraft(d, c).checks.find((x) => x.id === id)?.state;

test("bài đủ chuẩn được 100 và không còn việc phải sửa", () => {
  const s = scoreDraft(good(), ctx);
  assert.deepEqual(nextFixes(s).map((c) => c.id), []);
  assert.deepEqual([s.total, s.seo, s.aeo, s.trust], [100, 100, 100, 100]);
  assert.ok(Math.abs(Object.values(GROUPS).reduce((n, g) => n + g.share, 0) - 1) < 1e-9);
});

test("điểm tăng ghi ở từng mục đúng bằng phần điểm tổng còn thiếu", () => {
  const s = scoreDraft({ ...good(), faq: [], seo_title: "Ngắn", sources: "" }, ctx);
  const missing = nextFixes(s).reduce((n, c) => n + c.gain, 0);
  assert.ok(Math.abs(100 - missing - s.total) < 1);
  assert.ok(nextFixes(s).every((c, i, a) => i === 0 || a[i - 1]!.gain >= c.gain) && nextFixes(s).every((c) => c.fix !== ""));
});

test("SEO và AEO/GEO chấm riêng: hỏng hộp trả lời không kéo điểm SEO nếu tóm tắt đã nêu chủ thể", () => {
  const before = scoreDraft(good(), ctx), after = scoreDraft({ ...good(), summary: "Everton gặp Sunderland trên sân nhà.", answer_box: "Đây là trận đáng xem." }, ctx);
  assert.equal(after.seo, before.seo);
  assert.ok(after.aeo < 75);
  assert.equal(state({ ...good(), answer_box: "Đây là trận Everton gặp Sunderland, 41%." }, "answer_alone"), "miss");
});

test("còn lỗi chặn thì điểm dừng ở mức trần; bài vốn thấp hơn trần thì giữ nguyên", () => {
  const s = scoreDraft(good(), { ...ctx, blocked: true });
  assert.deepEqual([s.total, s.capped], [CAP, true]);
  const low = scoreDraft(emptyDraft(), { ...ctx, pair: null, author: null, blocked: true, noOwnFact: true });
  assert.ok(low.total < CAP && !low.capped);
});

test("chủ thể: bài gắn trận lấy tên đội, bỏ từ chung; ô câu tìm kiếm chính được ưu tiên", () => {
  assert.deepEqual(subjectOf({ focus: "" }, ["Manchester United FC", "Brighton & Hove Albion FC"]), [["manchester"], ["brighton", "hove", "albion"]]);
  assert.deepEqual(subjectOf({ focus: "Radar Index là gì" }, pair), [["radar"], ["index"]]);
  assert.deepEqual(subjectOf({ focus: "" }, null), []);
  assert.equal(state({ ...good(), focus: "" , match_id: null }, "focus", { ...ctx, pair: null }), "miss");
});

test("bài giải thích cần câu định nghĩa; loại khác cần con số", () => {
  const d: Draft = { ...good(), kind: "explainer", focus: "Radar Index là gì", answer_box: "Radar Index là thước đo sức mạnh của một đội." };
  assert.equal(state(d, "definition"), "pass");
  assert.equal(state(d, "answer_number"), undefined);
  assert.equal(state({ ...d, answer_box: "Radar Index làm rõ sức mạnh đội bóng." }, "definition"), "miss", "\"làm\" không phải \"là\"");
});

test("chủ thể nằm xa đầu câu vẫn được nhận ra; dữ kiện Radar AI nhập từ biểu mẫu được tính là dữ kiện riêng", () => {
  const far = { ...good(), summary: `Everton ${"giữ bóng tốt trên sân nhà ".repeat(6)}trước Sunderland.`, answer_box: "Khả năng thắng của Everton là 41%." };
  assert.equal(state(far, "in_opening"), "pass");
  const own = { ...good(), facts: [{ label: "Xác suất Everton thắng (Radar AI)", value: "41%" }] };
  assert.ok(!checkDraft(own, [], []).warnings.some((w) => w.message.startsWith("Bài chưa có dữ kiện riêng")));
  assert.ok(checkDraft(good(), [], []).warnings.some((w) => w.message.startsWith("Bài chưa có dữ kiện riêng")));
});

test("tiêu đề phần chung chung, khẳng định quá mức và bài tranh ý đều bị trừ, kèm lời chỉ đúng chỗ", () => {
  const d = good();
  d.sections[0]!.heading = "Kết luận";
  assert.equal(state(d, "headings"), "part");
  assert.ok(nextFixes(scoreDraft(d, ctx)).some((c) => c.fix.includes('"Kết luận"')));
  assert.equal(state({ ...good(), summary: "Everton chắc chắn thắng Sunderland." }, "measured"), "miss");
  assert.equal(state(good(), "one_topic", { ...ctx, clash: "Bài khác" }), "miss");
});

test("chấm từ báo cáo của bộ kiểm; nháp trống không làm hỏng phép tính", () => {
  const empty = emptyDraft(), s = scoreFor(empty, checkDraft(empty, [], []), { pair: null, author: null, clash: null });
  assert.ok(Number.isFinite(s.total) && s.total >= 0 && s.total <= CAP);
  assert.equal(s.checks.find((c) => c.id === "own_facts")!.state, "miss");
});

test("định dạng không làm lệch điểm; liên kết nội bộ và hình được chấm riêng", () => {
  const d = good(), bold = { ...d, sections: d.sections.map((s) => ({ ...s, text: s.text.replaceAll("Everton giữ", "**Everton** giữ") })) };
  assert.equal(scoreDraft(bold, ctx).total, scoreDraft(d, ctx).total);
  assert.equal(state({ ...d, sections: [d.sections[0]!] }, "in_links"), "miss");
  assert.equal(state({ ...d, match_id: null }, "visual"), "miss");
  assert.equal(state({ ...d, match_id: null, sections: [...d.sections, { layer: "data", heading: "Điểm hai đội", text: '::chart {"title":"Điểm","facts":["Dữ kiện 1","Dữ kiện 2"]}' }] }, "visual"), "pass");
});
