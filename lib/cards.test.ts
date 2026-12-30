import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cardHash, cardImage, EMPTY_MANIFEST, inCardWindow, leagueCard, matchCard, questionCard, siteCard, teamCard, financeCard, type CardManifest, gridCard } from "./cards.ts";
import type { Match } from "./football-view.ts";

const match = (over: Partial<Match> = {}): Match => ({ id: 7, round: "19", kickoff_at: "2026-12-26T12:30:00Z", kickoff_confirmed: true, status: "scheduled", home_team_id: 1, away_team_id: 2, home_score: null, away_score: null, slug_vi: "a", slug_en: "b", ...over });
const names = { home: "Arsenal", away: "Chelsea" };
const model = { p_home: 0.523, p_draw: 0.251, p_away: 0.226 };

test("thẻ trận sắp đá: giờ theo từng ngôn ngữ, ba phần trăm cộng đủ 100", () => {
  const vi = matchCard("vi", "Ngoại hạng Anh", match(), names, model);
  assert.equal(vi.when, "19:30 Thứ Bảy, 26/12, giờ Việt Nam");
  assert.deepEqual(vi.shares, [52, 25, 23]);
  assert.equal(vi.score, null);
  assert.match(vi.caption, /đã khoá/);
  assert.equal(matchCard("en", "Premier League", match(), names, model).when, "Sat 26 Dec, 12:30 UTC");
});

test("thẻ trận: chưa khoá thì không có con số; giờ chưa chốt chỉ nói ngày theo UTC; trận hoãn nói hoãn", () => {
  const open = matchCard("vi", "La Liga", match(), names, null);
  assert.equal(open.shares, null);
  assert.match(open.caption, /sẽ khoá/);
  // Giờ tạm 00:00 UTC ngày 17/1 là 07:00 ngày 17/1 ở Việt Nam, nhưng 23:00 UTC ngày 16 mới là chỗ dễ lệch: lấy ngày theo UTC.
  assert.equal(matchCard("vi", "La Liga", match({ kickoff_at: "2027-01-17T00:00:00Z", kickoff_confirmed: false }), names, null).when, "Dự kiến Chủ Nhật, 17/1, chưa chốt giờ");
  assert.equal(matchCard("en", "La Liga", match({ status: "postponed" }), names, null).when, "Postponed");
});

test("thẻ trận đã đá: có tỉ số; có dự đoán thì nói Radar AI đã nói gì, không có thì không hứa sẽ khoá", () => {
  const done = match({ status: "finished", home_score: 2, away_score: 1 });
  const withModel = matchCard("en", "Premier League", done, names, model);
  assert.deepEqual(withModel.score, { home: 2, away: 1 });
  assert.match(withModel.caption, /before the match/);
  assert.equal(matchCard("vi", "Ngoại hạng Anh", done, names, null).caption, "Kết quả chung cuộc");
});

test("thẻ giải: bốn đội đứng đầu theo khả năng vô địch; chưa có dự báo thì không có thẻ", () => {
  const odds = [{ name: "B", title: 0.14 }, { name: "A", title: 0.82 }, { name: "E", title: 0 }, { name: "C", title: 0.02 }, { name: "D", title: 0.011 }];
  const card = leagueCard("vi", "Ngoại hạng Anh", "2026/27", odds)!;
  assert.deepEqual(card.rows.map((r) => [r.name, r.percent, r.label]), [["A", 82, "82%"], ["B", 14, "14%"], ["C", 2, "2%"], ["D", 1, "1%"]]);
  assert.equal(card.caption, "Từ mô phỏng phần còn lại của mùa");
  assert.equal(leagueCard("en", "Premier League", "2026/27", []), null);
});

test("thẻ câu hỏi: đúng câu hỏi của trang, chữ phần trăm viết như trang; ảnh chỉ trả cho đúng câu hỏi; cúp có thẻ giải", () => {
  const card = questionCard("vi", "Đội nào vào top 4 La Liga 2026/27?", [{ name: "B", p: 0.62 }, { name: "A", p: 0.998 }, { name: "C", p: 0.004 }])!;
  assert.equal(card.title, "Đội nào vào top 4 La Liga 2026/27?");
  assert.deepEqual(card.rows.map((r) => `${r.name} ${r.label}`), ["A >99%", "B 62%", "C <1%"]);
  assert.equal(questionCard("en", "x", []), null);
  const manifest: CardManifest = { matches: {}, questions: { "8": { vi: "aaaa" } }, leagues: { "champions-league": { vi: "bbbb" } }, site: { vi: "cccc" } };
  assert.equal(cardImage(manifest, "vi", { question: 8 }), "/the/vi/cau-hoi-8-aaaa.png");
  assert.equal(cardImage(manifest, "vi", { question: 9 }), "/the/vi/trang-cccc.png");
  assert.equal(cardImage(manifest, "vi", { match: 5, league: "champions-league" }), "/the/vi/giai-champions-league-bbbb.png");
});

test("cửa sổ vẽ thẻ: chỉ trận quanh hôm nay", () => {
  const now = Date.parse("2026-12-23T00:00:00Z");
  assert.equal(inCardWindow({ kickoff_at: "2026-12-26T12:30:00Z" }, now), true);
  assert.equal(inCardWindow({ kickoff_at: "2026-12-19T12:30:00Z" }, now), true);
  assert.equal(inCardWindow({ kickoff_at: "2026-12-18T12:30:00Z" }, now), false);
  assert.equal(inCardWindow({ kickoff_at: "2027-01-02T12:30:00Z" }, now), false);
});

test("dấu vân tay đổi khi nội dung đổi; ảnh lùi dần từ trận về giải về trang", () => {
  const a = matchCard("vi", "Ngoại hạng Anh", match(), names, model);
  assert.equal(cardHash(a), cardHash(matchCard("vi", "Ngoại hạng Anh", match(), names, model)));
  assert.notEqual(cardHash(a), cardHash(matchCard("vi", "Ngoại hạng Anh", match({ status: "finished", home_score: 1, away_score: 0 }), names, model)));
  assert.match(cardHash(siteCard("en")), /^[0-9a-f]{8}$/);
  const manifest: CardManifest = { matches: { "7": { vi: "aaaaaaaa" } }, leagues: { "la-liga": { vi: "bbbbbbbb", en: "cccccccc" } }, site: { vi: "dddddddd", en: "eeeeeeee" } };
  assert.equal(cardImage(manifest, "vi", { match: 7, league: "la-liga" }), "/the/vi/tran-7-aaaaaaaa.png");
  assert.equal(cardImage(manifest, "en", { match: 7, league: "la-liga" }), "/the/en/giai-la-liga-cccccccc.png");
  assert.equal(cardImage(manifest, "en", { match: 9, league: "serie-a" }), "/the/en/trang-eeeeeeee.png");
  assert.equal(cardImage(EMPTY_MANIFEST, "vi", { match: 7 }), null);
});

test("danh sách ảnh trong kho phải rỗng: ảnh chỉ được vẽ lúc dựng trang", () => {
  assert.deepEqual(JSON.parse(readFileSync(new URL("./cards-manifest.json", import.meta.url), "utf8")), EMPTY_MANIFEST);
});

test("thẻ đội: vị trí, điểm, hiệu số có dấu, phong độ theo chữ của từng ngôn ngữ; chưa đá thì không có thẻ; ảnh ưu tiên thẻ đội", () => {
  const row = { rank: 3, points: 30, played: 17, gf: 28, ga: 31, form: ["win", "draw", "loss"] as const };
  const vi = teamCard("vi", "Ngoại hạng Anh", "2026/27", "Brighton", { ...row, form: [...row.form] })!;
  assert.deepEqual(vi.stats.map((s) => `${s.label} ${s.value}`), ["Hạng 3", "Điểm 30", "Trận 17", "Hiệu số −3"]);
  assert.deepEqual(vi.form.map((f) => f.letter), ["T", "H", "B"]);
  const en = teamCard("en", "Premier League", "2026/27", "Brighton", { ...row, gf: 31, ga: 28, form: [...row.form] })!;
  assert.deepEqual([en.stats[3]!.value, en.form.map((f) => f.letter).join("")], ["+3", "WDL"]);
  assert.equal(teamCard("vi", "x", "y", "z", { rank: 1, points: 0, played: 0, gf: 0, ga: 0, form: [] }), null);
  const manifest = { matches: {}, leagues: { "premier-league": { vi: "aaaa" } }, teams: { "7": { vi: "bbbb" } }, site: { vi: "cccc" } };
  assert.equal(cardImage(manifest, "vi", { team: 7, league: "premier-league" }), "/the/vi/doi-7-bbbb.png");
  assert.equal(cardImage(manifest, "vi", { team: 8, league: "premier-league" }), "/the/vi/giai-premier-league-aaaa.png");
  assert.equal(cardImage({ matches: {}, leagues: {}, site: { vi: "cccc" } }, "vi", { team: 7 }), "/the/vi/trang-cccc.png");
});

test("thẻ tài chính: số mới nhất, số một năm trước, đường đứt ở chỗ thiếu số, nguồn; chuỗi quá ngắn thì không có thẻ", () => {
  const i = { slug_vi: "a", slug_en: "a", name_vi: "Lãi suất", name_en: "Rate", description_vi: "", description_en: "", unit: "%", decimals: 2, frequency: "monthly" as const, transform: "none" as const,
    source: { name: "Fed New York", terms_url: "/", attribution: "Federal Reserve Bank of New York" } };
  const points = [{ period: "2025-11-01", value: 4 }, { period: "2025-12-01", value: 5 }, { period: "2026-01-01", value: 4.5 }, { period: "2026-06-01", value: 3 }, { period: "2026-12-01", value: 3.5 }];
  const vi = financeCard("vi", i, points)!;
  assert.deepEqual([vi.name, vi.value, vi.period, vi.yearAgo, vi.source], ["Lãi suất", "3,50%", "tháng 12/2026", "Một năm trước (tháng 12/2025): 5,00%", "Nguồn: Fed New York"]);
  assert.deepEqual(vi.line.map((part) => part.length), [3, 1, 1]);
  assert.deepEqual([vi.line[0]![0], vi.line[0]![1]!.y, vi.line[1]![0]!.y], [{ x: 0, y: 0.5 }, 1, 0]);
  const en = financeCard("en", i, points, ["Fed New York", "BLS"])!;
  assert.deepEqual([en.value, en.source], ["3.50%", "Worked out by Sports Finance Radar from Fed New York and BLS figures"]);
  assert.equal(financeCard("vi", i, points.slice(0, 1)), null);
  assert.equal(cardImage({ matches: {}, leagues: {}, indicators: { a: { vi: "dddd" } }, site: { vi: "cccc" } }, "vi", { indicator: "a" }), "/the/vi/chi-so-a-dddd.png");
});

test("bản đồ tỉ số: nhãn lấy đúng ô đậm nhất, và chỉ trả ảnh khi hỏi đúng nó", () => {
  const match = { kind: "match" as const, locale: "vi" as const, league: "Giải", home: "A", away: "B", score: null, when: "19:30", shares: [50, 25, 25] as [number, number, number], draw: "Hoà", caption: "", tagline: "t" };
  const card = gridCard(match, { cells: [[0.1, 0.05], [0.2, 0.12]], max: 1, beyond: 0.53, best: { home: 1, away: 0 } });
  assert.equal(card.best, "1–0 · 20%");
  assert.equal(card.rows, "Hàng: số bàn của A");
  assert.equal(cardImage({ matches: { "1": { vi: "aa" } }, leagues: {}, site: {} }, "vi", { grid: 1 }), null);
  assert.match(cardImage({ matches: {}, grids: { "1": { vi: "bb" } }, leagues: {}, site: {} }, "vi", { grid: 1 })!, /ti-so-1-bb/);
});
