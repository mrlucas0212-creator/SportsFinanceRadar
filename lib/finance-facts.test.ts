import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDraft, fromRow, bodyOf } from "./admin/article.ts";
import { buildFinanceFacts, financeEvents, financeNeeds, financeStates, readLedger, type FinanceSite } from "./finance-facts.ts";
import { gateFinance, parseFinance } from "./machine-article.ts";

// Số giả.
const series = (slug: string, name: string, unit: string, decimals: number, points: [string, number][], frequency: "daily" | "monthly" = "daily") => ({
  indicator: { slug_vi: slug, slug_en: slug, name_vi: name, name_en: name, description_vi: "", description_en: "", unit, decimals, frequency, transform: "none" as const, source: { name: `Nguồn ${slug}`, terms_url: "/", attribution: null } },
  points: points.map(([period, value]) => ({ period, value })),
});
const ledger = readLedger("id,question,level,model_version_id,p_at_least,p_baseline,data_period,recorded_at,closes_at\n1,us-inflation-2030-02,3,6,0.7,0.5,2030-01-01,2030-01-02T00:00:00Z,2030-03-01T00:00:00Z\n2,us-inflation-2030-02,3.1,6,0.45,0.5,2030-01-01,2030-01-02T00:00:00Z,2030-03-01T00:00:00Z")
  .concat(readLedger("id,question,outcome,model_version_id,p,p_baseline,recorded_at,closes_at\n3,fed-2030-02-20,cut,4,0.004,0.1,2030-01-02T00:00:00Z,2030-02-20T00:00:00Z\n4,fed-2030-02-20,hike,4,0.3,0.1,2030-01-05T00:00:00Z,2030-02-20T00:00:00Z\n4,fed-2030-02-20,hike,4,0.25,0.1,2030-01-02T00:00:00Z,2030-02-20T00:00:00Z"));
const site: FinanceSite = {
  items: [series("ti-gia", "Tỉ giá", "USD", 4, [["2029-01-10", 1.2], ["2029-06-01", 1.25], ["2030-01-10", 1.08]]), series("a-2-nam", "Lợi suất 2 năm", "%", 2, [["2029-01-10", 3], ["2030-01-10", 4.25]]), series("b", "Lãi suất", "%", 2, [["2029-01-10", 3.2], ["2030-01-10", 4]]), series("us-inflation", "Lạm phát", "%", 1, [["2029-12-01", 2.9], ["2030-01-01", 3.02]], "monthly")],
  ledger, now: Date.parse("2030-01-12T00:00:00Z"),
};
const values = (refs: string[], locale: "vi" | "en" = "vi") => buildFinanceFacts(refs, locale, site).facts.map((f) => f.value);

test("mã ra đúng giá trị, thay đổi, cao nhất và hiệu hai chỉ số", () => {
  assert.deepEqual(values(["ti-gia@2030-01-10", "ti-gia@2029-01-10..2030-01-10", "ti-gia@high:2029-01-10..2030-01-10", "a-2-nam@2029-01-10..2030-01-10", "a-2-nam~b@2030-01-10", "a-2-nam~b@2029-01-10"]),
    ["1,0800 USD", "−10,0%", "1,2500 USD (01/06/2029)", "+1,25 điểm phần trăm", "+0,25 điểm phần trăm", "−0,20 điểm phần trăm"]);
  assert.equal(buildFinanceFacts(["ti-gia@2030-01-10"], "en", site).facts[0]!.label, "Tỉ giá, January 10, 2030");
});

test("xác suất lấy lần khoá đầu tiên; lạm phát tách ba ngả từ các mốc", () => {
  assert.deepEqual(values(["radar:fed-2030-02-20:hike", "radar:fed-2030-02-20:cut", "radar:us-inflation-2030-02:up", "radar:us-inflation-2030-02:same", "radar:us-inflation-2030-02:down"]), ["25%", "dưới 1%", "45%", "25%", "30%"]);
});

test("số cũ, kỳ không có, câu đã chốt đều bị báo", () => {
  const why = (refs: string[], s = site) => buildFinanceFacts(refs, "vi", s).problems.join("\n");
  assert.match(why(["ti-gia@2029-01-10"]), /bài dùng số tới 2029-01-10/);
  assert.match(why(["us-inflation@2029-12-01"]), /trong khi trang đã có/);
  assert.match(why(["ti-gia@2030-01-09"]), /không có số cho kỳ/);
  assert.match(why(["ti-gia~b@2030-01-10"]), /cùng tính bằng %/);
  assert.match(why(["radar:fed-2030-02-20:hike"], { ...site, now: Date.parse("2030-03-01T00:00:00Z") }), /đã chốt/);
  assert.match(why(["tùy tiện"]), /không đúng dạng/);
});

const raw = (text: string) => ({ kind: "finance", topic: "thu", lang: "vi", slug: "thu", title: "Tỉ giá giảm 10,0% sau một năm", summary: "Tóm tắt đủ dài để qua bước kiểm trường bắt buộc của bài.", answer_box: "Tỉ giá ngày 10/01/2030 là 1,0800, giảm 10,0% so với một năm trước đó.",
  sections: [{ layer: "data", heading: "Tỉ giá một năm qua", text }], facts: ["ti-gia@2030-01-10", "ti-gia@2029-01-10..2030-01-10", "a-2-nam@2030-01-10"], faq: [], sources: "Nguồn ti-gia | https://example.com", seo_title: "Tiêu đề SEO thử đủ dài", seo_description: "Mô tả" });

test("số trong câu chữ phải có trong bảng; ngày và kỳ hạn trong nhãn được tính; thiếu nguồn thì chặn", () => {
  const problems = (text: string) => { const p = parseFinance(raw(text)); assert.ok("article" in p); return gateFinance(p.article, site, [], []).problems.join("\n"); };
  const good = problems("Ngày 10/01, lợi suất 2 năm là 4,25%.");
  assert.doesNotMatch(good, /Con số/);
  assert.match(good, /thiếu nguồn "Nguồn a-2-nam"/);
  assert.match(problems("Lợi suất là 4,52%."), /Con số "4.52%" chưa có/);
  assert.match(problems("Ngày 11/01 có biến động."), /Con số "11\/1"/);
});

test("bài đã đăng đọc lại từ cơ sở dữ liệu vẫn qua cùng luật số", () => {
  const p = parseFinance(raw("Ngày 10/01, lợi suất 2 năm là 4,25%.")); assert.ok("article" in p);
  const { draft } = gateFinance(p.article, site, [], []);
  const again = fromRow({ id: 1, translation_group: "x", lang: "vi", kind: "finance", slug: draft.slug, title: draft.title, summary: draft.summary, body: bodyOf(draft), sources: [], seo_title: "", seo_description: "", noindex: false, author_id: 1 });
  assert.equal(checkDraft(again, [], []).errors.some((e) => /Con số/.test(e.message)), false);
  // Bài người viết: nhãn là chữ gõ tay nên số trong nhãn không được tính là dữ kiện.
  assert.equal(checkDraft({ ...again, origin: undefined }, [], []).errors.some((e) => /Con số/.test(e.message)), true);
});

test("facts gõ số tay hoặc topic lạ thì từ chối", () => {
  assert.ok("error" in parseFinance({ ...raw("x"), facts: [{ label: "a", value: "1" }] }));
  assert.ok("error" in parseFinance({ ...raw("x"), topic: "Có Dấu" }));
  assert.ok("error" in parseFinance({ ...raw("x"), kind: "preview" }));
});

test("kết quả phép đo lấy từ hằng số của trang, không gõ tay", () => {
  const r = buildFinanceFacts(["measure:rate-gap", "measure:yield-gap", "measure:yield-gap-later"], "vi", { items: [], ledger: [], now: Date.parse("2030-01-01") });
  assert.deepEqual([r.problems.length, r.facts.map((f) => f.value)], [0, ["56%", "70%", "61%"]]);
});

const ALL = ["ti-gia@2030-01-10", "ti-gia@2029-01-10..2030-01-10", "ti-gia@high:2029-01-10..2030-01-10", "ti-gia@low:2029-01-10..2030-01-10", "a-2-nam~b@2030-01-10", "us-inflation@2030-01-01", "us-inflation@2029-12-01..2030-01-01", "radar:fed-2030-02-20:hike", "radar:fed-2030-02-20:cut", "radar:us-inflation-2030-02:up", "radar:us-inflation-2030-02:same", "radar:us-inflation-2030-02:down", "measure:rate-gap", "measure:yield-gap", "measure:yield-gap-later"];

test("bài đã đăng: mọi dạng nhãn máy sinh ra đều đọc ngược được, sai số thì báo số đúng", () => {
  for (const lang of ["vi", "en"] as const) {
    const { facts } = buildFinanceFacts(ALL, lang, site);
    assert.equal(facts.length, ALL.length);
    assert.deepEqual(financeStates(facts, lang, site), facts.map(() => ({ state: "match" })), lang);
    assert.deepEqual(financeStates(facts.map((f) => ({ ...f, value: `${f.value}1` })), lang, site), facts.map((f) => ({ state: "drift", now: f.value })), lang);
  }
  // Lịch công bố thật nằm trong mã, EUR/USD có câu hỏi riêng.
  const radar = { ...site, now: Date.parse("2026-12-28T00:00:00Z"), ledger: [{ question: "eur-usd-2027-01-29", outcome: "1.1", p: 0.053, recorded_at: "2026-12-26T00:00:00Z", closes_at: "2027-01-29T00:00:00Z" }] };
  for (const lang of ["vi", "en"] as const) {
    const { facts } = buildFinanceFacts(["release:us-inflation:2026-12", "radar:eur-usd-2027-01-29:1.10"], lang, radar);
    assert.equal(facts.length, 2);
    assert.deepEqual(financeStates(facts, lang, { ...radar, now: Date.parse("2027-06-01T00:00:00Z") }), [{ state: "match" }, { state: "match" }], "đã công bố, đã chốt vẫn kiểm được");
  }
});

test("bài đã đăng: có số mới không làm bài cũ thành sai; nguồn sửa hay bỏ đúng kỳ đó thì báo", () => {
  const { facts } = buildFinanceFacts(ALL, "vi", site), states = (s: FinanceSite) => financeStates(facts, "vi", s).map((x) => x.state);
  const points = (slug: string, change: (p: { period: string; value: number }[]) => { period: string; value: number }[]): FinanceSite => ({ ...site, now: Date.parse("2030-06-01T00:00:00Z"), items: site.items.map((x) => (x.indicator.slug_en === slug ? { ...x, points: change([...x.points]) } : x)) });
  assert.ok(states(points("ti-gia", (p) => [...p, { period: "2030-05-31", value: 1.5 }])).every((s) => s === "match"));
  assert.ok(states(points("us-inflation", (p) => [...p, { period: "2030-02-01", value: 3.4 }])).every((s) => s === "match"), "tăng hay giảm vẫn so với tháng 1");
  const revised = financeStates(facts, "vi", points("ti-gia", (p) => p.map((x) => (x.period === "2030-01-10" ? { ...x, value: 1.09 } : x))));
  assert.deepEqual(revised.slice(0, 2), [{ state: "drift", now: "1,0900 USD" }, { state: "drift", now: "−9,2%" }]);
  assert.equal(revised[4]!.state, "match", "chỉ số khác không liên quan");
  assert.equal(states(points("ti-gia", (p) => [...p.filter((x) => x.period !== "2030-01-10"), { period: "2030-01-11", value: 1 }]))[0], "off");
  assert.equal(states(points("ti-gia", (p) => p.filter((x) => x.period > "2029-01-10")))[1], "manual", "kỳ nằm trước phần đã đọc thì không kết luận");
  assert.ok(states({ ...site, ledger: [] }).slice(7, 12).every((s) => s === "manual"), "không đọc được sổ cái thì không kết luận");
});

test("nhãn lạ để người đối chiếu; biết phải đọc lùi tới đâu và câu hỏi nào", () => {
  const states = (label: string) => financeStates([{ label, value: "1" }], "vi", site)[0]!.state;
  for (const label of ["Tỉ giá", "Tỉ giá, hôm qua", "Giá vàng, 10/01/2030", "Tỉ giá trừ Lãi suất, 10/01/2030", "Tỉ giá, thay đổi từ 10/01/2030 tới 10/01/2029", ""]) assert.equal(states(label), "manual", label);
  const { facts } = buildFinanceFacts(ALL, "en", site);
  assert.deepEqual(financeNeeds(facts, "en", site.items), { questions: ["fed-2030-02-20", "us-inflation-2030-02"], since: "2029-01-10" });
  assert.deepEqual(financeNeeds([], "en", site.items), { questions: [], since: null });
});

test("sự kiện trong bài: đúng giờ kết quả ra, gộp dòng cùng sự kiện, hai ngôn ngữ như nhau", () => {
  const locks = [["us-inflation-2026-12", "3"], ["us-inflation-2026-12", "3.1"], ["fed-2027-01-27", "hold"], ["eur-usd-2027-07-30", "1.1"]].map(([question, outcome]) => ({ question: question!, outcome: outcome!, p: 0.4, recorded_at: "2026-12-26T00:00:00Z", closes_at: "2027-08-01T00:00:00Z" }));
  const s = { ...site, now: Date.parse("2026-12-28T00:00:00Z"), ledger: locks, items: site.items.map((x) => (x.indicator.slug_en === "us-inflation" ? { ...x, points: [{ period: "2026-11-01", value: 3 }] } : x)) };
  for (const lang of ["vi", "en"] as const) {
    const { facts, problems } = buildFinanceFacts(["release:us-inflation:2026-12", "radar:us-inflation-2026-12:up", "radar:fed-2027-01-27:hold", "radar:eur-usd-2027-07-30:1.10", "us-inflation@2026-11-01", "measure:rate-gap"], lang, s);
    assert.deepEqual(problems, []);
    assert.deepEqual(financeEvents(facts, lang), [
      { at: "2027-01-13T13:30:00.000Z", what: "Lạm phát Mỹ tháng 12/2026 đã công bố ngày 13/01/2027" },
      { at: "2027-01-27T19:00:00.000Z", what: "Fed đã họp xong ngày 27/01/2027" },
      { at: "2027-07-30T14:00:00.000Z", what: "Câu hỏi tỉ giá EUR/USD đã tới ngày chốt 30/07/2027" },
    ]);
  }
  assert.deepEqual(financeEvents([{ label: "Tỉ giá, 10/01/2030", value: "1" }], "vi"), [], "số của ngày đã qua không phải sự kiện");
});
