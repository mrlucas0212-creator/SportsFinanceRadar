import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyOf, checkDraft, fullText, groupFindings, emptyDraft, fromRow, nextSteps, slugify, sourcesOf, toPayload, type Draft, matchLabel, twinDraft, canPublishNow, pathIndex, visibility } from "./article.ts";

const long = "Arsenal đứng đầu bảng sau mười tám vòng và giữ khoảng cách với nhóm bám đuổi. ".repeat(30);
const good = (): Draft => ({
  ...emptyDraft(), title: "Arsenal giữ ngôi đầu sau vòng 18", slug: "arsenal-giu-ngoi-dau-sau-vong-18", summary: "Arsenal thắng trận thứ tư liên tiếp và nới khoảng cách ở ngôi đầu.",
  answer_box: "Arsenal đang dẫn đầu với 42 điểm sau 18 vòng, hơn đội xếp sau 5 điểm.",
  sections: [{ layer: "data", heading: "Bảng xếp hạng", text: `${long}\n\nĐội có 42 điểm.` }],
  facts: [{ label: "Điểm của Arsenal", value: "42" }, { label: "Số vòng", value: "18" }, { label: "Khoảng cách", value: "5" }],
  faq: [{ q: "Arsenal có bao nhiêu điểm?", a: "Arsenal có 42 điểm." }], sources: "Premier League | https://www.premierleague.com/tables",
  seo_title: "Arsenal giữ ngôi đầu sau vòng 18", seo_description: "Arsenal dẫn đầu với 42 điểm sau 18 vòng. Số liệu, Radar AI và những điều cần biết trước vòng kế tiếp.", author_id: 1,
});
const names = ["Arsenal", "Premier League"];

test("đường dẫn bỏ dấu, kể cả chữ đ", () => {
  assert.equal(slugify("Đội bóng Bồ Đào Nha – 2026/27!"), "doi-bong-bo-dao-nha-2026-27");
});

test("các đoạn cách nhau một dòng trống; phần trống bị bỏ", () => {
  const body = bodyOf({ ...good(), sections: [{ layer: "data", heading: "A", text: "Một\nhai.\n\nBa." }, { layer: "model", heading: " ", text: " " }] });
  assert.deepEqual(body.sections, [{ layer: "data", heading: "A", paragraphs: ["Một hai.", "Ba."] }]);
});

test("nguồn phải có tên và địa chỉ https", () => {
  assert.deepEqual(sourcesOf("A | https://a.example/x\nB | http://b.example\nkhông có gạch"), { sources: [{ name: "A", url: "https://a.example/x" }], bad: ["B | http://b.example", "không có gạch"] });
});

test("bài đủ trường và mọi con số có trong bảng dữ kiện thì không còn lỗi chặn", () => {
  assert.deepEqual(checkDraft(good(), names, []).errors, []);
});

test("con số không có trong bảng dữ kiện thì chặn đăng", () => {
  const d = good();
  d.sections[0]!.text += "\n\nĐội ghi 37 bàn.";
  assert.deepEqual(checkDraft(d, names, []).errors.map((e) => e.message), ['Con số "37" chưa có trong bảng dữ kiện.']);
});

test("từ cấm, thiếu nguồn, trùng bài cũ đều chặn; tên lạ chỉ nhắc", () => {
  const d = { ...good(), sources: "", answer_box: "Arsenal chắc thắng với 42 điểm sau 18 vòng, hơn đội xếp sau 5 điểm." };
  const r = checkDraft(d, [], [`${d.title}\n${long}`]);
  const messages = r.errors.map((e) => e.message).join(" ");
  assert.match(messages, /chắc thắng/);
  assert.match(messages, /ít nhất một nguồn/);
  assert.match(messages, /trùng/);
  assert.ok(r.warnings.some((w) => w.message.includes("Arsenal")));
  assert.ok(!r.errors.some((e) => e.message.includes("Tên riêng")));
});

test("từ huyền học ngoài phần Huyền học thì chặn; trong phần đó thì được", () => {
  const bad = good();
  bad.sections[0]!.text += "\n\nTheo thần số thì khác.";
  assert.ok(checkDraft(bad, names, []).errors.some((e) => e.message.includes("Huyền học")));
  const ok = good();
  ok.sections.push({ layer: "mystic", heading: "Cho vui", text: "Theo thần số thì khác." });
  assert.deepEqual(checkDraft(ok, names, []).errors, []);
});

test("lưu rồi đọc lại ra đúng bản nháp", () => {
  const d = good();
  const p = toPayload(d, { errors: [], warnings: [] });
  const back = fromRow({ ...p, id: 7, translation_group: "g", author_id: 1 });
  assert.deepEqual({ ...back, id: null, translation_group: null }, { ...d, sections: [{ layer: "data", heading: "Bảng xếp hạng", text: bodyOf(d).sections[0]!.paragraphs.join("\n\n") }] });
});

test("nút chuyển trạng thái theo vai trò", () => {
  assert.deepEqual(nextSteps("draft", "writer", true).map((s) => s.to), ["submitted"]);
  assert.deepEqual(nextSteps("draft", "writer", false), []);
  assert.deepEqual(nextSteps("submitted", "writer", true), []);
  assert.deepEqual(nextSteps("submitted", "editor", true).map((s) => s.to), ["changes_requested"]);
  assert.deepEqual(nextSteps("submitted", "editor", false).map((s) => s.to), ["approved", "changes_requested"]);
  assert.deepEqual(nextSteps("submitted", "owner", true).map((s) => s.to), ["approved", "changes_requested"]);
  assert.deepEqual(nextSteps("approved", "owner", true).map((s) => s.to), ["published", "changes_requested"]);
  assert.deepEqual(nextSteps("published", "data", false), []);
});

test("lỗi đăng nhập hiện bằng tiếng Việt; câu lạ và lỗi của cơ sở dữ liệu giữ nguyên", async () => {
  const { errorText } = await import("./article.ts");
  assert.equal(errorText("Invalid login credentials"), "Email hoặc mật khẩu không đúng.");
  assert.match(errorText("Invalid TOTP code entered"), /Mã 6 số/);
  assert.match(errorText("TypeError: Failed to fetch"), /Không kết nối/);
  assert.equal(errorText("Bài chưa qua kiểm: còn lỗi phải sửa"), "Bài chưa qua kiểm: còn lỗi phải sửa");
});

test("bản ngôn ngữ kia: giữ nhóm dịch và các liên kết, đổi ngôn ngữ, không chép chữ", () => {
  const twin = twinDraft({ ...emptyDraft(), id: 9, translation_group: "g-1", lang: "vi", kind: "preview", title: "Arsenal gặp Chelsea", slug: "arsenal-gap-chelsea", author_id: 2, team_id: 5, match_id: 77, competition_id: 1 });
  assert.equal(twin.id, null);
  assert.equal(twin.translation_group, "g-1");
  assert.equal(twin.lang, "en");
  assert.equal(twin.title, "");
  assert.deepEqual([twin.kind, twin.author_id, twin.team_id, twin.match_id, twin.competition_id], ["preview", 2, 5, 77, 1]);
});

test("liên kết giải, đội, trận đi theo bài khi lưu và khi mở lại", () => {
  const d = { ...emptyDraft(), team_id: 5, match_id: 77 };
  const p = toPayload(d, { errors: [], warnings: [], checked_at: "x" } as never);
  assert.deepEqual([p.competition_id, p.team_id, p.match_id], [null, 5, 77]);
});

test("nhãn trận: ngày theo giờ Việt Nam", () => {
  assert.equal(matchLabel({ id: 1, kickoff_at: "2026-12-26T17:30:00Z", home: "Arsenal", away: "Chelsea" }), "27/12/2026 · Arsenal – Chelsea");
});

test("trạng thái nói thẳng người đọc đã thấy bài chưa; duyệt xong chưa phải là đã đăng", () => {
  assert.equal(visibility("published").live, true);
  for (const s of ["draft", "submitted", "changes_requested", "approved", "withdrawn"] as const) assert.match(visibility(s).text, /^Người đọc chưa thấy bài này/);
  assert.match(visibility("approved").text, /Đăng bài/);
  assert.equal(pathIndex("changes_requested"), 0);
  assert.equal(canPublishNow("submitted", "owner", true), true);
  assert.equal(canPublishNow("submitted", "editor", true), false); // biên tập viên không tự duyệt bài mình
  assert.equal(canPublishNow("submitted", "writer", true), false);
  assert.equal(canPublishNow("approved", "owner", false), false);
});

test("gọi tắt tên đội không bị nhắc; tên gõ sai vẫn nhắc, và nhắc trùng lời gộp một dòng", () => {
  const d = { ...good(), title: "Arsenal và Brighton ở Việt Nam sau vòng 18" };
  assert.ok(!checkDraft(d, [...names, "Brighton & Hove Albion"], []).warnings.some((w) => w.message.startsWith("Tên riêng")));
  const wrong = checkDraft({ ...d, title: "Trận của Brigthon sau vòng 18", faq: [{ q: "Vì sao Brigthon thắng?", a: "vì Brigthon hay hơn." }] }, names, []).warnings;
  const seen = groupFindings(wrong).filter((w) => w.message.includes("Brigthon"));
  assert.equal(seen.length, 1);
  assert.equal(seen[0]!.where, "Tiêu đề, Hỏi đáp 1");
});

test("định dạng: số đã gắn được kiểm như chữ thường; chỗ sẽ trống trên trang thì chặn đăng", () => {
  const base = good(), at = (text: string, facts = base.facts) => checkDraft({ ...base, facts, sections: [...base.sections, { layer: "data", heading: "Thêm", text }] }, names, []).errors.filter((e) => e.where === `Phần ${base.sections.length + 1}`).map((e) => e.message);
  const facts = [...base.facts, { label: "Bàn thắng A", value: "77" }, { label: "Bàn thắng B", value: "66" }];
  assert.deepEqual(at("Có **{{Bàn thắng A}}** bàn, xem [trang đội](/vi/doi/arsenal-1999).", facts), []);
  assert.match(at("Có {{Bàn thắng A}} bàn.").join(), /không còn trong bảng dữ kiện/);
  assert.match(at("Có **77** bàn.").join(), /77/, "số in đậm vẫn phải có trong bảng");
  assert.deepEqual(at('::chart {"title":"A ghi nhiều hơn B","facts":["Bàn thắng A","Bàn thắng B"]}', facts), []);
  assert.match(at('::chart {"title":"A ghi nhiều hơn B","facts":["Bàn thắng A","Bàn thắng B"]}').join(), /không còn trong bảng/);
  assert.match(at("::chart {hỏng").join(), /hình hỏng/);
  const image = { file: `${"a".repeat(32)}-800.webp`, w: 800, h: 450, alt: "khán đài kín chỗ", caption: "", credit: "AP", rights: "licensed", source: "" };
  assert.match(at(`::image ${JSON.stringify(image)}`).join(), /đường dẫn tới nơi ghi giấy phép/);
  assert.deepEqual(at(`::image ${JSON.stringify({ ...image, source: "https://example.com/licence" })}`), []);
});

test("so trùng bài dùng chữ người đọc thấy, không dùng ký hiệu", () => {
  const body = bodyOf({ ...good(), answer_box: "Có {{Điểm}}", facts: [{ label: "Điểm", value: "42" }] });
  assert.match(fullText("T", body), /Có 42/);
});
