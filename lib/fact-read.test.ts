import assert from "node:assert/strict";
import { test } from "node:test";
import { matchMoments, matchNumbers, teamMoments, type Audited } from "./article-audit.ts";
import { doneBy } from "./match-view.ts";
import { namesOf, readFact } from "./fact-read.ts";
import { factStates } from "./fact-suggest.ts";
import type { Match, Team } from "./football-view.ts";

// Giải giả lập bốn đội; không có số nào là số thật.
const team = (id: number, name: string, short_name = name) => ({ id, slug: name, name, short_name, code: null, crest: null, founded: null, venue: null }) as unknown as Team;
const teams = [team(1, "Ipswich Town"), team(2, "Brentford"), team(3, "Leeds United"), team(4, "Everton")];
let next = 100;
const match = (home: number, away: number, at: string, score: [number, number] | null) =>
  ({ id: next++, round: "1", kickoff_at: at, status: score ? "finished" : "scheduled", home_team_id: home, away_team_id: away, home_score: score?.[0] ?? null, away_score: score?.[1] ?? null, slug_vi: "", slug_en: "", kickoff_confirmed: true }) as unknown as Match;
const played = [match(1, 3, "2026-12-01T15:00:00Z", [0, 2]), match(2, 4, "2026-12-01T15:00:00Z", [3, 1]), match(4, 1, "2026-12-08T15:00:00Z", [1, 1]), match(3, 2, "2026-12-08T15:00:00Z", [0, 0])];
const big = match(1, 2, "2026-12-26T15:00:00Z", null);
const table = { teams, matches: [...played, big], tiebreakers: null };
const forecast = {
  p_home: 0.158512, p_draw: 0.204659, p_away: 0.636829, scoreline: [{ home: 1, away: 2, p: 0.1288 }, { home: 0, away: 2, p: 0.0985 }, { home: 1, away: 1, p: 0.0852 }],
  expected_goals: { home: 1, away: 2.18 }, ratings: { home: { rating: 1313, sd: 64 }, away: { rating: 1549, sd: 48 } },
};
const numbers = matchNumbers(table, played, big, forecast);
const read = (label: string, value: string, lang: "vi" | "en" = "vi") => readFact({ label, value }, numbers, lang);
const ok = (label: string, value: string, lang?: "vi" | "en") => assert.deepEqual(read(label, value, lang), { state: "match" }, `${label} = ${value}`);
const now = (label: string, value: string, want: string, lang?: "vi" | "en") => assert.deepEqual(read(label, value, lang), { state: "drift", now: want }, label);

test("đọc nhãn tự đặt về dự đoán đã khoá", () => {
  ok("Xác suất theo Radar AI: Ipswich, hoà, Brentford", "16%; 20%; 64%");
  ok("Xác suất theo Radar AI: Brentford, hoà, Ipswich", "64%; 20%; 16%");
  now("Xác suất theo Radar AI: Ipswich, hoà, Brentford", "16%; 20%; 63%", "16%; 20%; 64%");
  ok("Khả năng Brentford không thắng", "36%");
  ok("Tỉ số dễ xảy ra nhất: Brentford thắng 2–1, Brentford thắng 2–0, hoà 1–1", "13%; 10%; 9%");
  now("Tỉ số dễ xảy ra nhất: Brentford thắng 2–1, hoà 1–1", "10%; 9%", "13%; 9%");
  ok("Radar Index: Ipswich, Brentford", "1.313 ±64; 1.549 ±48");
  ok("Bàn kỳ vọng: Ipswich, Brentford", "1,0; 2,2");
  ok("Radar Index: Ipswich, Brentford", "1,313; 1,549", "en");
  ok("Expected goals: Ipswich, Brentford", "1.0; 2.2", "en");
  assert.deepEqual(read("Chênh lệch Radar Index", "236, lớn nhất vòng"), { state: "part" }, "số đúng nhưng câu 'lớn nhất vòng' máy không kiểm được");
});

test("đọc nhãn về bảng xếp hạng và kết quả; sai chỗ nào sửa đúng chỗ đó", () => {
  ok("Brentford trên bảng xếp hạng", "thứ 1, 4 điểm sau 2 trận, 3 bàn thắng, 1 bàn thua");
  now("Brentford trên bảng xếp hạng", "thứ 3, 4 điểm sau 1 trận", "thứ 1, 4 điểm sau 2 trận");
  ok("Brentford trên sân khách: thắng, hoà, thua", "0; 1; 0 (1 trận)");
  now("Ipswich trong hai trận gần nhất: thắng, hoà, thua", "1; 0; 1", "0; 1; 1");
  ok("Số trận thắng trong 2 trận gần nhất: Ipswich, Brentford", "0; 1");
  ok("Bàn thắng – bàn thua: Ipswich, Brentford", "1–3; 3–1");
  ok("Khoảng cách điểm giữa hai đội", "3");
  ok("Brentford bất bại (số trận liên tiếp)", "2");
  ok("Brentford in the league table", "1st, 4 points after 2 matches", "en");
});

test("giờ đá: so theo múi giờ ghi trong nhãn, không ghi múi giờ thì không đoán", () => {
  ok("Giờ đá (giờ Việt Nam)", "22:00, 26/12");
  now("Giờ đá (giờ Việt Nam)", "21:30, 26/12", "22:00, 26/12");
  ok("Kick-off (UTC)", "15:00, 26/12", "en");
  assert.equal(read("Giờ đá", "22:00, 26/12"), null);
});

test("không chắc nhãn nói về số nào thì không kết luận", () => {
  for (const [label, value] of [
    ["Everton trên bảng xếp hạng", "thứ 4, 1 điểm sau 2 trận"], ["Hai lần gặp nhau gần đây", "Brentford thắng 1–0 và 4–3"], ["Brentford trong 9 trận gần nhất: thắng, hoà, thua", "1; 1; 0"],
    ["Ipswich trên sân nhà trong 5 trận gần nhất: thắng, hoà, thua", "1; 1; 0"], ["Bàn kỳ vọng: Brentford", "2,2"], ["Tỉ số dễ xảy ra nhất: 5–5", "0%"],
  ] as const) assert.equal(read(label, value), null, label);
  assert.equal(readFact({ label: "Xác suất theo Radar AI: Ipswich, hoà, Brentford", value: "16%; 20%; 64%" }, { ...numbers, forecast: null }, "vi"), null);
  assert.equal(readFact({ label: "Brentford trên bảng xếp hạng", value: "thứ 1" }, { ...numbers, table: false }, "vi"), null, "trận cúp không có bảng xếp hạng");
});

test("tên đội: nhận tên gọi tắt, trừ khi tên tắt chỉ được nhiều đội", () => {
  assert.deepEqual(namesOf({ name: "Brighton & Hove Albion", short_name: "Brighton Hove" }), ["Brighton & Hove Albion", "Brighton Hove", "Brighton"]);
  assert.deepEqual(namesOf({ name: "Manchester City", short_name: "Man City" }), ["Manchester City", "Man City"]);
});

const preview: Audited = { kind: "preview", published_at: "2026-12-24T10:00:00Z", updated_at: "2026-12-24T10:00:00Z" };
const states = (matches: Match[], m: Match, a: Audited, at: string) =>
  factStates([{ label: "Brentford trên bảng xếp hạng", value: "thứ 1, 4 điểm sau 2 trận" }], matchMoments(matches, m, a, Date.parse(at)).map((x) => ({ facts: [], numbers: matchNumbers({ ...table, matches }, x.prior, m, forecast) })), "vi")[0]!;

test("bài nhận định: trận khác làm đổi thứ hạng không phải lỗi; đội đá thêm trận trước giờ bóng lăn thì phải báo", () => {
  // Cùng ngày, trận sớm hơn đưa Everton vượt Brentford: bài viết hôm 24/12 không sai.
  const early = match(4, 3, "2026-12-26T12:00:00Z", [9, 0]);
  assert.equal(states([...played, early, big], big, preview, "2026-12-26T14:30:00Z").state, "match");
  // Chính Brentford đá bù giữa lúc đăng và giờ bóng lăn: người đọc trước trận đang thấy số cũ.
  const extra = match(2, 4, "2026-12-25T15:00:00Z", [1, 0]);
  assert.equal(states([...played, extra, big], big, preview, "2026-12-26T10:00:00Z").state, "drift");
  // Sau giờ bóng lăn bài là hồ sơ của lúc viết, không bắt sửa nữa.
  assert.equal(states([...played, extra, big], big, preview, "2026-12-27T10:00:00Z").state, "match");
  // Kết quả của chính trận này không được lọt vào số trước trận.
  const over = { ...big, status: "finished", home_score: 5, away_score: 0 } as Match;
  assert.equal(states([...played, over], over, preview, "2026-12-27T10:00:00Z").state, "match");
  // Nguồn sửa một kết quả cũ thì mọi thời điểm đều đổi: phải báo.
  const fixed = played.map((m) => (m.home_team_id === 2 ? ({ ...m, home_score: 1 } as Match) : m));
  assert.equal(states([...fixed, big], big, preview, "2026-12-27T10:00:00Z").state, "drift");
});

test("bài sau trận nhận số trước và sau trận; bài giải thích luôn so với hôm nay", () => {
  const over = { ...big, status: "finished", home_score: 0, away_score: 1 } as Match, all = [...played, over];
  const [after, prior] = matchMoments(all, over, { ...preview, kind: "recap", published_at: "2026-12-27T00:00:00Z" }, Date.parse("2027-01-10T00:00:00Z"));
  assert.equal(after!.prior.length, 5);
  assert.equal(prior!.prior.length, 4);
  assert.equal(teamMoments(all, { ...preview, kind: "explainer" }, "2026-12-28T00:00:00Z").length, 1);
  assert.equal(teamMoments(all, { ...preview, kind: "analysis" }, "2026-12-28T00:00:00Z").length, 3);
  assert.equal(doneBy(all, "2026-12-26T16:00:00Z").length, 4, "trận đang đá chưa có kết quả");
});

test("câu kể phong độ: mỗi tỉ số phải có trong các trận gần nhất, mỗi số đếm phải đúng", () => {
  ok("Ipswich trong 2 trận gần nhất", "hoà 1–1, thua 0–2");
  ok("Ipswich trong hai trận gần nhất", "không thắng, tổng tỉ số 1–3");
  ok("Brentford trong 2 trận gần nhất", "thắng 3–1 rồi hoà 0–0, bất bại");
  ok("Trận gần nhất của Ipswich: hoà trên sân Everton", "1–1 (8/12)");
  ok("Ipswich in their last 2 matches", "drew 1–1, lost 0–2", "en");
  const off = (label: string, value: string, why: RegExp) => { const s = read(label, value); assert.equal(s?.state, "off", `${label} = ${value}`); assert.match((s as { why: string }).why, why); };
  off("Ipswich trong 2 trận gần nhất", "hoà 1–1, thua 0–3", /không thấy trận thua 0–3/);
  off("Ipswich trong 2 trận gần nhất", "thua cả 2", /thua 2, trang là 1/);
  off("Ipswich trong hai trận gần nhất", "không thắng, tổng tỉ số 2–3", /trang là 1–3/);
  off("Brentford trong 2 trận gần nhất", "không thắng", /có 1 trận thắng/);
  off("Trận gần nhất của Ipswich: hoà trên sân Everton", "1–1 (9/12)", /ngày 9\/12/);
  // Trận gần nhất là trận hoà, nên "trận gần nhất thua 0–2" sai dù tỉ số 0–2 có trong hai trận.
  off("Ipswich trong 2 trận gần nhất", "một trận gần nhất thua 0–2", /không thấy trận thua 0–2/);
  // Bài nói tới nhiều trận hơn trang có: không kết luận.
  assert.equal(read("Ipswich trong 5 trận gần nhất", "thua cả 5"), null);
});

test("câu kể đối đầu: mùa này và các mùa trước, đúng đội thắng, đúng sân, đúng ngày", () => {
  const past = [
    { season_year: 2025, played_on: "2026-05-10", home_team_id: 1, away_team_id: 2, home_score: 0, away_score: 1 },
    { season_year: 2025, played_on: "2025-10-26", home_team_id: 2, away_team_id: 1, home_score: 4, away_score: 3 },
    { season_year: 2024, played_on: "2025-03-02", home_team_id: 1, away_team_id: 2, home_score: 2, away_score: 2 },
  ];
  const n = matchNumbers(table, played, big, forecast, true, past);
  const at = (label: string, value: string) => readFact({ label, value }, n, "vi");
  assert.deepEqual(at("Hai lần gặp nhau gần đây", "Brentford thắng 1–0 (tháng 5/2026) và 4–3"), { state: "match" });
  assert.deepEqual(at("Ba lần gặp nhau gần nhất", "Brentford thắng 2 (1–0, 4–3), hoà 1 (2–2)"), { state: "match" });
  assert.deepEqual(at("Hai lần gần nhất Ipswich tiếp Brentford", "thua 0–1 (10/5), hoà 2–2"), { state: "match" });
  assert.deepEqual(at("Ba lần gặp nhau gần đây: số trận Brentford thắng", "2"), { state: "match" });
  assert.deepEqual(at("Ba lần gặp nhau gần đây: số trận Brentford thắng", "3"), { state: "drift", now: "2" });
  assert.equal(at("Hai lần gặp nhau gần đây", "Ipswich thắng 1–0 và 4–3")?.state, "off", "sai đội thắng");
  assert.equal(at("Hai lần gặp nhau gần đây", "Brentford thắng 1–0 (tháng 4/2026) và 4–3")?.state, "off", "sai tháng");
  assert.equal(at("Ba lần gặp nhau gần nhất", "Brentford thắng 3")?.state, "off", "sai số trận thắng");
  assert.equal(at("Đối đầu mùa trước", "Ipswich 1–0 Brentford (10/5)")?.state, "off", "viết ngược tỉ số");
  assert.deepEqual(at("Đối đầu mùa trước", "Ipswich 0–1 Brentford (10/5); lượt đi thua 3–4"), { state: "match" });
  // Trang chỉ có ba lần gặp: bài kể bốn lần thì máy không kết luận.
  assert.equal(at("Bốn lần gặp nhau gần nhất", "Brentford thắng 3"), null);
  // Không có lịch sử nào: để người đối chiếu.
  assert.equal(read("Hai lần gặp nhau gần đây", "Brentford thắng 1–0"), null);
});

test("khả năng cả hai cùng ghi bàn đọc từ bảng tỉ số của bản đã khoá", () => {
  const n = { ...numbers, forecast: { ...forecast, scenarios: { both_score: 0.5649, goalless: 0.0462 } } };
  assert.deepEqual(readFact({ label: "Cả hai cùng ghi bàn; không có bàn thắng", value: "56%; 5%" }, n, "vi"), { state: "match" });
  assert.deepEqual(readFact({ label: "Cả hai cùng ghi bàn; không có bàn thắng", value: "59%; 5%" }, n, "vi"), { state: "drift", now: "56%; 5%" });
  assert.deepEqual(readFact({ label: "Both teams to score", value: "56%" }, n, "en"), { state: "match" });
  assert.equal(read("Cả hai cùng ghi bàn", "56%"), null, "bản khoá không dựng lại được bảng tỉ số thì không kết luận");
});

test("nhãn ghi đơn vị (%) thì giá trị có hay không có dấu % đều là một số", () => {
  const views = [{ facts: [{ label: "Tỉ lệ trận sạch lưới của Ipswich (%)", value: "6" }] }];
  assert.deepEqual(factStates([{ label: "Tỉ lệ trận sạch lưới của Ipswich (%)", value: "6%" }], views, "vi"), [{ state: "match" }]);
  assert.deepEqual(factStates([{ label: "Tỉ lệ trận sạch lưới của Ipswich (%)", value: "7%" }], views, "vi"), [{ state: "drift", now: "6" }]);
});

test("vào top 4 theo kết quả trận: nhận các lần mô phỏng được phép, không trộn hai lần", () => {
  const cell = (win: string, draw: string, lose: string) => ({ iterations: 10_000, cells: [{ side: 1 as const, kind: "top4" as const, win, draw, lose }, { side: 0 as const, kind: "relegation" as const, win: "41%", draw: "52%", lose: "<1%" }] });
  const n = { ...numbers, stakes: [cell("24%", "15%", "9%"), cell("23%", "15%", "8%")] };
  const at = (label: string, value: string, lang: "vi" | "en" = "vi") => readFact({ label, value }, n, lang);
  assert.deepEqual(at("Brentford vào top 4 nếu thắng, hoà, thua", "24%; 15%; 9%"), { state: "match" });
  assert.deepEqual(at("Brentford vào top 4 nếu thắng, hoà, thua", "23%; 15%; 8% (10.000 lần mô phỏng)"), { state: "match" });
  assert.deepEqual(at("Brentford vào top 4 nếu thắng, hoà, thua", "24%; 15%; 8%"), { state: "drift", now: "24%; 15%; 9%" }, "ghép số của hai lần khác nhau");
  assert.deepEqual(at("Brentford vào top 4 nếu thắng, hoà, thua", "23%; 15%; 8% (5.000 lần mô phỏng)")?.state, "drift");
  assert.deepEqual(at("Khả năng Ipswich xuống hạng nếu hoà", "52%"), { state: "match" });
  assert.deepEqual(at("Ipswich relegation chance with a win, a draw", "41%; 52%", "en"), { state: "match" });
  assert.equal(at("Ipswich vô địch nếu thắng", "3%"), null, "trang không có dòng này");
  assert.equal(at("Brentford vào top 4", "24%"), null, "không ghi nếu kết quả nào thì không đoán");
});

test("độ chuẩn: khớp thì xác nhận, không khớp thì để người đối chiếu", () => {
  const n = { ...numbers, track: [{ hit: 51, count: 223 }, { hit: 50, count: 222 }] };
  assert.deepEqual(readFact({ label: "Kết quả được đánh giá cao nhất ở mức này đã xảy ra", value: "50% trong 222 trận kiểm lại" }, n, "vi"), { state: "match" });
  assert.equal(readFact({ label: "Kết quả được đánh giá cao nhất ở mức này đã xảy ra", value: "51% trong 222 trận kiểm lại" }, n, "vi"), null);
  assert.deepEqual(readFact({ label: "Top outcome at this level has happened", value: "50% in 222 back-checked matches" }, n, "en"), { state: "match" });
});

test("dòng gộp nhiều trận: đúng giờ, đúng số trận, đúng nhóm đã khoá", () => {
  const peer = (top: string, gap: number, kickoff_at = big.kickoff_at, mine = false) => ({ mine, kickoff_at, top: [top], gap });
  const n = { ...numbers, peers: [peer("51", 55, "2026-12-26T12:30:00Z"), peer("52", 66), peer("64", 236, big.kickoff_at, true), peer("43", 300)] };
  const at = (label: string, value: string) => readFact({ label, value }, n, "vi");
  assert.deepEqual(at("Kết quả được đánh giá cao nhất ở ba trận 22:00", "64%; 52%; 43%"), { state: "match" }, "thứ tự nào cũng được");
  assert.deepEqual(at("Kết quả được đánh giá cao nhất ở ba trận 22:00", "64%; 52%; 47%"), { state: "drift", now: "64%; 52%; 43%" });
  assert.equal(at("Kết quả được đánh giá cao nhất ở bốn trận 22:00", "64%; 52%; 43%; 51%"), null);
  assert.equal(at("Kết quả được đánh giá cao nhất ở ba trận 19:30", "64%; 52%; 43%"), null);
  assert.deepEqual(at("Chênh lệch Radar Index", "236, lớn nhất trong ba trận đã khoá của vòng"), { state: "match" }, "trận thứ tư khoá sau lúc viết");
  assert.equal(at("Chênh lệch Radar Index", "236, lớn nhất trong 4 trận đã khoá của vòng")?.state, "off");
  assert.deepEqual(at("Chênh lệch Radar Index", "235, lớn nhất trong ba trận đã khoá của vòng"), { state: "drift", now: "236, lớn nhất trong ba trận đã khoá của vòng" });
});

test("chênh lệch hai đội; lần gặp gần nhất là đúng một lần; trận trong ngoặc thuộc cả dãy", () => {
  ok("Chênh lệch thứ hạng; chênh lệch bàn thua", "3 bậc; 2 bàn");
  now("Chênh lệch thứ hạng; chênh lệch bàn thua", "3 bậc; 5 bàn", "3 bậc; 2 bàn");
  ok("Chênh lệch điểm giữa hai đội", "3");
  const past = [{ season_year: 2025, played_on: "2026-05-10", home_team_id: 1, away_team_id: 2, home_score: 0, away_score: 1 }, { season_year: 2025, played_on: "2025-10-26", home_team_id: 2, away_team_id: 1, home_score: 4, away_score: 3 }];
  const n = matchNumbers(table, played, big, forecast, true, past);
  assert.deepEqual(readFact({ label: "Lần gặp nhau gần nhất", value: "Brentford thắng 1–0" }, n, "vi"), { state: "match" });
  assert.equal(readFact({ label: "Lần gặp nhau gần nhất", value: "Brentford thắng 4–3" }, n, "vi")?.state, "off", "4–3 có thật nhưng là lần trước nữa");
  assert.deepEqual(readFact({ label: "Most recent meeting", value: "Brentford won 1–0" }, n, "en"), { state: "match" });
  assert.equal(readFact({ label: "Last meeting", value: "Brentford won 4–3" }, n, "en")?.state, "off");
  ok("Brentford trong hai trận gần nhất", "thắng 1, hoà 1 (có trận 3–1)");
  assert.equal(read("Brentford trong hai trận gần nhất", "thắng 1, hoà 1 (có trận 1–3)")?.state, "off");
});
