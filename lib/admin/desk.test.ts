import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDraft, emptyDraft, toPayload, visibility, type Draft } from "./article.ts";
import { diffDraft, editKinds, trimCommon } from "./compare.ts";
import { currentAudits, deskTasks, intentClash, sameIntent, recapIdeas, seedPreview, seedRecap, storyIdeas, type DeskItem, type DeskMatch, type DoneMatch } from "./desk.ts";
import { fromVnInput, toVnInput, vnMoment } from "./time.ts";
import { factStates, type LockedForecast } from "../fact-suggest.ts";

const now = Date.parse("2026-12-26T03:00:00Z");
const item = (id: number, over: Partial<DeskItem> = {}): DeskItem => ({ id, translation_group: `g${id}`, lang: "vi", kind: "analysis", title: `Bài số ${id} nói về một chuyện riêng`, status: "draft", updated_at: "2026-12-25T00:00:00Z", published_at: null, created_by: "me", match_id: null, ...over });
const live = { status: "published", published_at: "2026-12-25T00:00:00Z" } as const;
const run = (items: DeskItem[], over: Partial<Parameters<typeof deskTasks>[0]> = {}) => Object.fromEntries(deskTasks({ items, edits: new Set(), kickoffs: new Map([[7, "2026-12-26T15:00:00Z"], [8, "2026-12-26T02:00:00Z"]]), now, me: "me", role: "owner", ...over }).map((t) => [t.key, t.ids]));
const match = (id: number, over: Partial<DeskMatch> = {}): DeskMatch => ({ id, kickoff_at: "2026-12-26T15:00:00Z", confirmed: true, status: "scheduled", home_team_id: 1, away_team_id: 2, home: "Everton", away: "Sunderland", competition_id: 3, ...over });

test("ô giờ hiểu là giờ Việt Nam dù máy đặt múi giờ nào", () => {
  assert.equal(fromVnInput("2026-12-26T22:00"), "2026-12-26T15:00:00.000Z");
  assert.equal(toVnInput(Date.parse("2026-12-26T18:30:00Z")), "2026-12-27T01:30");
  assert.equal(fromVnInput(""), null);
  assert.equal(vnMoment("2026-12-26T18:05:00Z"), "01:05, 27/12");
});

test("nhận định sắp tới giờ đá là việc gấp và không lặp lại ở mục chờ duyệt", () => {
  const t = run([item(1, { kind: "preview", match_id: 7, status: "submitted" }), item(2, { status: "submitted" }), item(3, { kind: "preview", match_id: 8, status: "approved" })]);
  assert.deepEqual(t, { soon: [1], submitted: [2], late: [3] });
});

test("bài hẹn giờ: trận dời sớm hơn giờ hẹn thì báo gấp", () => {
  const at = (published_at: string) => ({ kind: "preview", match_id: 7, status: "published", published_at }) as const;
  assert.deepEqual(run([item(1, at("2026-12-26T16:00:00Z")), item(2, at("2026-12-26T10:00:00Z"))]), { wrong: [1], scheduled: [2] });
});

test("thiếu bản kia: bỏ qua nhận định của trận đã đá và bài đã có bản kia, kể cả bản đang nháp", () => {
  const t = run([item(1, { ...live, kind: "preview", match_id: 8 }), item(2, { ...live, kind: "preview", match_id: 7 }), item(3, { ...live, translation_group: "x" }), item(4, { lang: "en", translation_group: "x" })]);
  assert.deepEqual(t.twin, [2]);
});

test("người viết chỉ thấy việc của mình", () => {
  const items = [item(1, { status: "changes_requested" }), item(2, { status: "changes_requested", created_by: "khac" }), item(3, { status: "submitted" })];
  assert.deepEqual(run(items, { role: "writer" }), { changes: [1] });
});

test("hai tiêu đề cùng ý thì nhận ra; khác con số hoặc khác điều hỏi thì không", () => {
  assert.ok(sameIntent("Radar Index là gì và cách đọc", "Cách đọc Radar Index là gì?"));
  assert.ok(!sameIntent("Arsenal sau vòng 18: giữ ngôi đầu", "Arsenal sau vòng 19: giữ ngôi đầu"));
  assert.ok(!sameIntent("Vì sao Fed giữ nguyên lãi suất", "Lạm phát Mỹ tháng này"));
});

test("cùng trận cùng loại là tranh ý; nhận định và tường thuật của một trận thì không", () => {
  const me = { id: null, lang: "vi", kind: "preview" as const, title: "Everton – Sunderland 26/12: cửa trên mong manh", match_id: 7 };
  assert.equal(intentClash(me, [item(1, { kind: "preview", match_id: 7 })])?.why, "match");
  assert.equal(intentClash(me, [item(1, { kind: "recap", match_id: 7, title: me.title })]), null);
  assert.equal(intentClash(me, [item(1, { kind: "preview", match_id: 7, status: "withdrawn" })]), null);
});

test("trận đáng viết: đổi cuộc đua nhiều nhất đứng đầu, rồi trận khó đoán; bỏ trận đã có bài, chưa khoá dự đoán, chưa chốt giờ", () => {
  const stake = { match_id: 12, team_id: 2, kind: "top4", p_if_home: 0.1, p_if_draw: 0.2, p_if_away: 0.3, n_home: 4000, n_draw: 2000, n_away: 4000 };
  const p = (p_home: number) => ({ p_home, p_draw: 0.2, p_away: 0.8 - p_home });
  const ideas = storyIdeas({
    matches: [match(10), match(11), match(12), match(13), match(14, { confirmed: false }), match(15)], items: [item(1, { kind: "preview", match_id: 13 })], now,
    stakes: new Map([[12, [stake]]]), shares: new Map([[10, p(0.6)], [11, p(0.41)], [12, p(0.7)], [13, p(0.5)], [14, p(0.5)]]),
  });
  assert.deepEqual(ideas.map((i) => i.match.id), [12, 11, 10]);
  assert.equal(ideas[0]!.reason, "Thắng hay thua làm khả năng vào top 4 của Sunderland đổi 20 điểm phần trăm.");
  assert.equal(ideas[1]!.reason, "Kết quả dễ xảy ra nhất theo Radar AI là 41%.");
});

test("khung bài nhận định: máy điền phần chắc chắn, bộ kiểm còn chặn tới khi người viết xong", () => {
  const d = seedPreview(match(7), [{ label: "Điểm của Everton", value: "18" }], 1, "https://x.example");
  assert.equal(d.slug, "nhan-dinh-everton-sunderland-26-12-2026");
  assert.deepEqual(d.facts.map((f) => f.value), ["22:00, 26/12", "18"]);
  const errors = checkDraft(d, ["Everton", "Sunderland"], []).errors;
  assert.ok(errors.some((e) => e.message.includes("dở dang")) && errors.some((e) => e.where === "Thân bài"));
  assert.ok(!errors.some((e) => e.message.startsWith("Con số")), "câu hỏi đáp điền sẵn không được tự mắc lỗi số");
});

test("đối chiếu bảng dữ kiện với trang: khớp, lệch, tự nhập", () => {
  assert.deepEqual(factStates([{ label: "A ", value: "1" }, { label: "B", value: "2" }, { label: "C", value: "3" }], [{ facts: [{ label: "A", value: "1" }, { label: "B", value: "5" }] }], "vi"), [{ state: "match" }, { state: "drift", now: "5" }, { state: "manual" }]);
});

test("so hai bản chỉ nêu chỗ đổi, kèm ngữ cảnh ngắn", () => {
  assert.deepEqual(trimCommon("một hai ba bốn năm", "một hai BA bốn năm", 1), { before: "… hai ba bốn …", after: "… hai BA bốn …" });
  assert.deepEqual(trimCommon("", "mới"), { before: "", after: "mới" });
  const a: Draft = { ...emptyDraft(), title: "Cũ", facts: [{ label: "Điểm", value: "42" }], sections: [{ layer: "data", heading: "H", text: "Đoạn một.\n\nĐoạn hai." }] };
  assert.deepEqual(diffDraft(a, structuredClone(a)), []);
  assert.deepEqual(diffDraft(a, { ...a, title: "Mới", facts: [{ label: "Điểm", value: "43" }] }).map((c) => c.where), ["Tiêu đề", "Dữ kiện 1"]);
});

test("loại sửa được chọn: đổi số thì không phải lỗi chữ; nhận định sau giờ bóng lăn chỉ còn đính chính", () => {
  const a: Draft = { ...emptyDraft(), kind: "preview", facts: [{ label: "Điểm", value: "42" }] };
  assert.deepEqual(editKinds(a, { ...a, title: "x" }, false), ["typo", "update", "correction"]);
  assert.deepEqual(editKinds(a, { ...a, facts: [{ label: "Điểm", value: "43" }] }, false), ["update", "correction"]);
  assert.deepEqual(editKinds(a, { ...a, kind: "analysis" }, true), ["correction"]);
});

test("nhắc cách viết: văn mẫu, tên nội bộ, cách gọi; không chặn", () => {
  const r = checkDraft({ ...emptyDraft(), title: "Trận đấu hứa hẹn sẽ hay", answer_box: "Mô hình chạy trên Supabase." }, [], []);
  assert.deepEqual(r.warnings.filter((w) => ["Giọng văn", "Tên nội bộ", "Cách gọi"].includes(w.where)).length, 3);
  assert.ok(!checkDraft({ ...emptyDraft(), title: "Coworker of the year" }, [], []).warnings.some((w) => w.where === "Tên nội bộ"), "khớp trọn từ");
});

test("mã lần lưu chỉ gửi khi sửa bài có sẵn; bài chưa có lần lưu nào vẫn gửi null để kiểm", () => {
  const report = { errors: [], warnings: [] };
  assert.ok(!("base_revision" in toPayload(emptyDraft(), report)));
  assert.equal(toPayload(emptyDraft(), report, null).base_revision, null);
  assert.equal(toPayload(emptyDraft(), report, 9).base_revision, 9);
});

test("bài hẹn giờ không bị báo là đang hiện trên web", () => {
  assert.equal(visibility("published", "20:00, 26/12").live, false);
  assert.equal(visibility("published").live, true);
});

const won = (id: number, over: Partial<DoneMatch> = {}): DoneMatch => ({ ...match(id), kickoff_at: "2026-12-25T15:00:00Z", status: "finished", score: { home: 2, away: 1 }, ninety: null, ...over });
const said = (p_home: number): LockedForecast => ({ p_home, p_draw: 0.25, p_away: 0.75 - p_home, scoreline: [{ home: 1, away: 1, p: 0.12 }, { home: 2, away: 1, p: 0.09 }] });
const told = (id: number, match_id: number, over: Partial<DeskItem> = {}) => ({ ...item(id, { ...live, kind: "preview", match_id, ...over }), slug: `nhan-dinh-${match_id}` });

test("trận vừa xong: đã đăng nhận định đứng đầu, rồi kết quả bất ngờ; bỏ trận đã có bài, quá ba ngày, chưa khoá dự đoán, hay không có gì đáng nói", () => {
  const list = recapIdeas({
    now, matches: [won(20), won(21), won(22), won(23), won(24, { kickoff_at: "2026-12-22T15:00:00Z" }), won(25), won(26)],
    items: [told(1, 20), told(2, 23), told(3, 23, { kind: "recap", status: "draft" }), told(4, 24), told(5, 25), told(6, 26, { status: "draft", published_at: null })],
    forecasts: new Map([[20, said(0.5)], [21, said(0.15)], [22, said(0.45)], [23, said(0.5)], [24, said(0.5)], [26, said(0.4)]]),
  });
  assert.deepEqual(list.map((x) => [x.match.id, x.promised]), [[20, true], [21, false]]);
  assert.equal(list[0]!.reason, "2–1. Kết quả trùng với khả năng Radar AI đánh giá cao nhất (50%).");
});

test("trận của đội đông người theo dõi: luôn vào hàng chờ và đứng trước, dù kết quả không bất ngờ", () => {
  const input = { now, matches: [won(20), won(21), won(22), won(23)], items: [told(1, 20), told(2, 21)], forecasts: new Map([[20, said(0.3)], [21, said(0.7)], [22, said(0.6)], [23, said(0.6)]]) };
  assert.deepEqual(recapIdeas(input, 1).map((x) => x.match.id), [20]);
  const list = recapIdeas({ ...input, important: new Set([21, 22]) });
  assert.deepEqual(list.map((x) => [x.match.id, x.promised]), [[21, true], [22, false], [20, true]]);
  assert.deepEqual(recapIdeas({ ...input, important: new Set([21, 22]) }, 1).map((x) => x.match.id), [21]);
});

test("trận có hiệp phụ: chấm theo tỉ số 90 phút, vẫn ghi tỉ số cuối", () => {
  const [x] = recapIdeas({ now, matches: [won(20, { ninety: { home: 1, away: 1 } })], items: [told(1, 20)], forecasts: new Map([[20, said(0.5)]]) });
  assert.equal(x!.got, 0.25);
  assert.ok(x!.reason.startsWith("2–1. "));
});

test("khung bài sau trận: dẫn về bài nhận định, số điền sẵn không tự mắc lỗi, bộ kiểm còn chặn tới khi người viết xong", () => {
  const [idea] = recapIdeas({ now, matches: [won(20)], items: [told(1, 20)], forecasts: new Map([[20, said(0.5)]]) });
  for (const facts of [[], [{ label: "Tỉ số Everton – Sunderland", value: "2–1" }, { label: "Xác suất Everton thắng (Radar AI)", value: "50%" }]]) {
    const d = seedRecap(idea!, facts, 1, "https://x.example");
    assert.equal(d.kind, "recap");
    assert.equal(d.slug, "ket-qua-everton-sunderland-25-12-2026");
    assert.ok(d.seo_title.length <= 65 && d.sources.endsWith("/vi/tin-tuc/nhan-dinh-20"));
    const errors = checkDraft(d, ["Everton", "Sunderland"], []).errors;
    assert.ok(errors.some((e) => e.message.includes("dở dang")));
    assert.deepEqual(errors.filter((e) => e.message.startsWith("Con số")), []);
  }
});

test("bài đang đăng lệch số: việc gấp, nêu rõ chỗ sai; bài đã sửa sau lượt kiểm hoặc đang có bản sửa thì không nhắc", () => {
  const post = item(1, { ...live, created_by: "me" });
  const audit = { id: 1, slug: "a", lang: "vi" as const, updated_at: "2026-12-25T00:00:00+00:00", matched: 3, manual: 1, issues: [{ kind: "number" as const, where: "Điểm của Arsenal", text: "Bài ghi 41, trang là 42." }, { kind: "text" as const, where: "Nguồn", text: "Cần ít nhất một nguồn dẫn." }] };
  const check = (x: DeskItem, edits: number[] = [], me = "me", role: "owner" | "writer" = "owner") => deskTasks({ items: [x], edits: new Set(edits), kickoffs: new Map(), now, me, role, audits: currentAudits([audit], [x]) });
  const tasks = check(post), drift = tasks.find((t) => t.key === "drift")!;
  assert.equal(drift.urgent, true);
  assert.deepEqual(drift.notes!.get(1), ["Điểm của Arsenal: Bài ghi 41, trang là 42."]);
  assert.ok(tasks.some((t) => t.key === "broken"));
  assert.ok(!check({ ...post, updated_at: "2026-12-26T01:00:00Z" }).some((t) => t.key === "drift"), "đã sửa sau lượt kiểm");
  assert.ok(!check(post, [1]).some((t) => t.key === "drift"), "bản sửa đã soạn: nằm ở nhóm chờ đưa lên web");
  assert.ok(!check(post, [], "khac", "writer").some((t) => t.key === "drift"), "người viết chỉ thấy việc của mình");
});

test("bài tài chính hết thời: nhắc khi sự kiện đã qua, thôi nhắc khi bài đã sửa sau đó hoặc bản sửa đang chờ", () => {
  const events = [{ at: "2026-12-26T02:00:00Z", what: "Sự kiện một" }, { at: "2026-12-27T02:00:00Z", what: "Sự kiện hai" }];
  const at = (updated_at: string, time: number, edits: number[] = []) => {
    const x = item(1, { ...live, kind: "finance", updated_at });
    const audits = currentAudits([{ id: 1, slug: "a", lang: "vi", updated_at, matched: 1, manual: 0, issues: [], events }], [x]);
    const t = deskTasks({ items: [x], edits: new Set(edits), kickoffs: new Map(), now: time, me: "me", role: "owner", audits }).find((y) => y.key === "past");
    return t ? [t.urgent, t.notes!.get(1)] : null;
  };
  const written = "2026-12-25T00:00:00Z", later = Date.parse("2026-12-28T00:00:00Z");
  assert.equal(at(written, Date.parse("2026-12-26T01:59:00Z")), null);
  assert.deepEqual(at(written, now), [true, ["Sự kiện một."]]);
  assert.deepEqual(at(written, later), [true, ["Sự kiện một.", "Sự kiện hai."]]);
  assert.deepEqual(at("2026-12-26T05:00:00Z", later), [true, ["Sự kiện hai."]], "đã viết lại cho sự kiện một");
  assert.equal(at("2026-12-27T05:00:00Z", later), null);
  assert.equal(at(written, later, [1]), null);
});
