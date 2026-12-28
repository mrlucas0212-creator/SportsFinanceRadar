import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyOf, checkDraft, emptyDraft, fromRow, type Draft, type Row } from "./admin/article.ts";
import { diffDraft } from "./admin/compare.ts";
import { flagsOf } from "./admin/inline-check.ts";
import { canLive, fragileWord, freshRows, liveChoices, liveFact, liveNeeds, liveNotices, liveRefs, readRef, type LiveSite } from "./live-facts.ts";
import { plainBody } from "./rich.ts";

const source = { name: "European Central Bank", terms_url: "/", attribution: "Source: ECB." };
const indicator = { slug_vi: "eur-usd", slug_en: "eur-usd", name_vi: "Tỉ giá EUR/USD", name_en: "EUR/USD exchange rate", description_vi: "", description_en: "", unit: "USD", decimals: 4, frequency: "daily" as const, transform: "none" as const, source };
const yields = { ...indicator, slug_vi: "loi-suat-2-nam", slug_en: "us-2-year-yield", name_vi: "Lợi suất Mỹ 2 năm", name_en: "US 2-year yield", unit: "%", decimals: 2 };
const site = (rate: number, period = "2026-12-23"): LiveSite => ({
  indicators: [{ indicator, points: [{ period: "2026-12-01", value: 1.1 }, { period, value: rate }] }, { indicator: yields, points: [{ period, value: 3.62 }] }],
  teams: new Map([["arsenal", { side: { name: "Arsenal", rank: 2, played: 18, points: 39, goals_for: 35, goals_against: 14, runs: [] }, as_of: "2026-12-27", attribution: "Football data provided by football-data.org" }]]),
  radar: { source: "model", scored: 45, brier: 0.6123, hit_rate: 0.511 }, today: "2026-12-28",
});

test("mã tham chiếu: chỉ nhận đúng ba dạng", () => {
  assert.deepEqual(readRef("indicator:eur-usd"), { on: "indicator", slug: "eur-usd" });
  assert.deepEqual(readRef("team:arsenal:points"), { on: "team", slug: "arsenal", what: "points" });
  for (const bad of ["", null, 3, "eur-usd", "indicator:eur-usd:x", "team:arsenal", "team:arsenal:cuoc", "radar:khac", "team:a/../b:points", "radar:scored:x"]) assert.equal(readRef(bad), null, String(bad));
  assert.deepEqual(liveNeeds(["team:a:points", "team:a:rank", "team:b:rank", "team:c:rank", "team:d:rank", "rác"]), { indicators: false, teams: ["a", "b", "c"], radar: false });
});

test("số hiện tại kèm ngày và nguồn, viết theo ngôn ngữ của bài", () => {
  assert.deepEqual(liveFact("indicator:eur-usd", "vi", site(1.1512)), { label: "Tỉ giá EUR/USD (mới nhất)", value: "1,1512 USD", live: { ref: "indicator:eur-usd", as_of: "23/12/2026", source: "European Central Bank" } });
  assert.equal(liveFact("indicator:eur-usd", "en", site(1.1512))!.value, "1.1512 USD");
  assert.deepEqual(liveChoices("vi", site(1)).filter((f) => f.live.ref.startsWith("team")).map((f) => [f.live.ref.split(":")[2], f.label, f.value]), [
    ["rank", "Hạng của Arsenal (mới nhất)", "2"], ["points", "Điểm của Arsenal (mới nhất)", "39"], ["played", "Số trận đã đá của Arsenal (mới nhất)", "18"], ["scored", "Bàn thắng của Arsenal (mới nhất)", "35"], ["conceded", "Bàn thua của Arsenal (mới nhất)", "14"]]);
  assert.deepEqual(["scored", "brier", "hits"].map((k) => liveFact(`radar:${k}`, "vi", site(1))!.value), ["45", "0,612", "51%"]);
  assert.deepEqual(liveNotices(["indicator:eur-usd", "indicator:us-2-year-yield", "team:arsenal:rank"], site(1)), ["Source: ECB.", "Football data provided by football-data.org"]);
});

test("chưa có hạng, chưa đủ trận hay chỉ số đã bỏ: không có số, không lệch sang số khác", () => {
  const s = site(1), side = { ...s.teams.get("arsenal")!.side, rank: null }, odd: LiveSite = { ...s, radar: { ...s.radar!, scored: 29 }, teams: new Map([["arsenal", { ...s.teams.get("arsenal")!, side }]]) };
  assert.equal(liveFact("team:arsenal:rank", "vi", odd), null);
  assert.equal(liveFact("team:arsenal:points", "vi", odd)!.value, "39");
  assert.equal(liveFact("radar:hits", "vi", odd), null, "dưới ngưỡng của trang bảng điểm");
  assert.equal(liveFact("indicator:da-bo", "vi", s), null);
});

const long = "Tỉ giá cho biết một đồng euro đổi được bao nhiêu đô la Mỹ và vì sao người đi du lịch nên quan tâm. ".repeat(24);
const draft = (patch: Partial<Draft> = {}): Draft => ({
  ...emptyDraft(), kind: "explainer", title: "Tỉ giá EUR/USD là gì và đọc thế nào", slug: "ti-gia-eur-usd-la-gi", summary: "Cách đọc tỉ giá EUR/USD, ai công bố và con số hiện tại nghĩa là gì.",
  answer_box: "Tỉ giá EUR/USD cho biết một euro đổi được bao nhiêu đô la Mỹ. Hiện nay là {{Tỉ giá EUR/USD (mới nhất)}}.",
  sections: [{ layer: "data", heading: "Cách đọc", text: `${long}\n\nSố gần nhất là **{{Tỉ giá EUR/USD (mới nhất)}}**.` }],
  facts: [liveFact("indicator:eur-usd", "vi", site(1.1512))!], faq: [{ q: "Ai công bố?", a: "Ngân hàng Trung ương châu Âu công bố mỗi ngày làm việc." }],
  sources: "ECB | https://www.ecb.europa.eu/", seo_title: "Tỉ giá EUR/USD là gì, đọc thế nào", seo_description: "Tỉ giá EUR/USD là gì, ai công bố, và cách đọc con số mới nhất mà không cần biết về tài chính.", author_id: 1, ...patch,
});
const errors = (d: Draft) => checkDraft(d, ["EUR", "USD"], []).errors.map((e) => `${e.where}: ${e.message}`);

test("số đổi thì mọi chỗ đã gắn đổi theo; mã hỏng giữ số cũ và ngày cũ; dòng thường không đụng tới", () => {
  const body = bodyOf({ ...draft(), facts: [...draft().facts, { label: "Số thường", value: "7" }, { label: "Đã bỏ (mới nhất)", value: "9", live: { ref: "indicator:da-bo", as_of: "01/12/2026", source: "X" } }] });
  const now = freshRows(body.key_numbers, "vi", site(1.2, "2027-01-04")), plain = plainBody({ ...body, key_numbers: now });
  assert.match(plain.answer_box, /1,2000 USD/);
  assert.match(plain.sections[0]!.paragraphs.at(-1)!, /1,2000 USD/);
  assert.equal(now[0]!.live!.as_of, "04/01/2027");
  assert.deepEqual(now.slice(1), body.key_numbers.slice(1));
  assert.deepEqual(freshRows([{ ...body.key_numbers[0]!, label: "Giá euro" }], "vi", site(1.2))[0]!.label, "Giá euro", "nhãn người viết đặt được giữ");
});

test("mã đi trọn vòng lưu và mở lại; so bản thấy dòng nào tự cập nhật", () => {
  const d = draft(), row = { ...d, id: 1, translation_group: "g", body: JSON.parse(JSON.stringify(bodyOf(d))), sources: [], author_id: 1 } as unknown as Row;
  assert.deepEqual(fromRow(row).facts, d.facts);
  assert.deepEqual(liveRefs(fromRow(row).facts), ["indicator:eur-usd"]);
  const still = { ...d, facts: d.facts.map(({ label, value }) => ({ label, value })) };
  assert.equal("live" in bodyOf(still).key_numbers[0]!, false);
  assert.deepEqual(diffDraft(still, d).map((c) => c.where), ["Dữ kiện 1"]);
});

test("bài gắn đúng thì qua; gõ tay số sống ở bất kỳ ô nào thì chặn", () => {
  assert.deepEqual(errors(draft()), []);
  const typed = "Giá là 1,1512 đô la, theo bản tin của ngân hàng trung ương mỗi ngày.";
  for (const [where, d] of [["Tóm tắt", draft({ summary: typed })], ["Mô tả SEO", draft({ seo_description: `${typed} Đọc cách hiểu con số này.` })], ["Tiêu đề", draft({ title: "Tỉ giá EUR/USD 1,1512 là gì" })], ["Hỏi đáp 1", draft({ faq: [{ q: "Giá bao nhiêu?", a: typed }] })], ["Hộp trả lời", draft({ answer_box: typed })], ["Phần 1", draft({ sections: [{ layer: "data", heading: "Cách đọc", text: `${long}\n\n${typed}` }] })]] as const)
    assert.ok(errors(d).some((e) => e.startsWith(`${where}: Số "1,1512" tự cập nhật`)), `${where}: ${errors(d).join(" | ")}`);
  assert.deepEqual(errors(draft({ summary: typed, facts: [...draft().facts, { label: "Tỉ giá ngày bài đăng", value: "1,1512" }] })), [], "có dòng số thường thì gõ được");
});

test("số sống chỉ ở bài giải thích, nhãn không ghi ngày, tối đa ba đội", () => {
  assert.ok(canLive("explainer") && !["preview", "recap", "analysis", "finance"].some(canLive));
  assert.match(errors(draft({ kind: "finance" })).join(), /chỉ dùng cho bài giải thích/);
  const f = draft().facts[0]!;
  assert.match(errors(draft({ facts: [f, { ...f, label: "Tỉ giá ngày 23/12/2026" }] })).join(), /không ghi ngày/);
  assert.match(errors(draft({ facts: [f, { label: "X", value: "1", live: { ...f.live!, ref: "gì đó" } }] })).join(), /không đọc được/);
  assert.match(errors(draft({ facts: [f, ...["a", "b", "c", "d"].map((t) => ({ label: `Điểm ${t}`, value: "1", live: { ...f.live!, ref: `team:${t}:points` } }))] })).join(), /tối đa 3 đội/);
});

test("tên chỉ số có số được nhắc lại trong câu", () => {
  const d = draft({ facts: [...draft().facts, liveFact("indicator:us-2-year-yield", "vi", site(1))!] });
  d.sections[0]!.text += "\n\nLợi suất Mỹ 2 năm hiện là {{Lợi suất Mỹ 2 năm (mới nhất)}}.";
  assert.deepEqual(errors(d), []);
});

test("câu so sánh cạnh số sống bị nhắc, câu khác thì không", () => {
  assert.equal(fragileWord("Giá là \uE000. Khi lãi suất tăng thì khác.", "vi"), null);
  assert.equal(fragileWord("Giá là \uE000, cao hơn đầu năm.", "vi"), "cao hơn");
  assert.equal(fragileWord("It is \uE000, up from spring.", "en"), "up from");
  const d = draft({ answer_box: "Tỉ giá EUR/USD đang ở {{Tỉ giá EUR/USD (mới nhất)}}, cao nhất kể từ mùa hè, theo ngân hàng trung ương." });
  assert.ok(checkDraft(d, ["EUR", "USD"], []).warnings.some((w) => w.where === "Hộp trả lời" && /cao nhất/.test(w.message)));
});

test("ô soạn gạch chân số sống gõ tay, nói rõ cách sửa", () => {
  const flags = flagsOf("Giá 1,1512 và 99.", draft().facts, "vi");
  assert.deepEqual(flags.map((f) => /tự cập nhật/.test(f.message)), [true, false]);
});
