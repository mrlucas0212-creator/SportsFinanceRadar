import assert from "node:assert/strict";
import { test } from "node:test";
import { FEATURES, featuresBefore, leagueFeaturesBefore, standoutFacts, standouts, topicsOf, type FeatureMatch, type TeamFeatures } from "./team-features.ts";

const day = (n: number) => new Date(Date.UTC(2026, 7, 1) + n * 86_400_000).toISOString();
let id = 0;
const game = (d: number, home: number, away: number, score: [number, number] | null): FeatureMatch => ({ id: ++id, kickoff_at: day(d), status: score ? "finished" : "scheduled", home_team_id: home, away_team_id: away, home_score: score?.[0] ?? null, away_score: score?.[1] ?? null });
// Đội 1: thắng 2-0 (nhà), hoà 1-1 (khách), thua 0-1 (nhà), thắng 3-0 (khách), thắng 1-0 (nhà), rồi một trận chưa đá.
const SEASON = [game(0, 1, 2, [2, 0]), game(7, 3, 1, [1, 1]), game(14, 1, 4, [0, 1]), game(21, 5, 1, [0, 3]), game(24, 1, 6, [1, 0]), game(30, 2, 1, null), game(3, 2, 3, [1, 0]), game(10, 4, 5, [2, 2])];

test("tính đúng từ các trận đã xong trước mốc", () => {
  const f = featuresBefore(SEASON, 1, day(30));
  assert.equal(f.played, 5);
  assert.deepEqual(f.values, { ppg: 2, form5: 10, scored: 1.4, conceded: 0.4, clean: 60, blank: 20, home_ppg: 2, rest_days: 6, load14: 2 });
  assert.equal("away_ppg" in f.values, false, "mới hai trận sân khách: chưa đủ mẫu");
});

test("không rò rỉ: trận đúng tại mốc và sau mốc không được tính, kể cả khi đã có kết quả", () => {
  const at = day(21);
  const before = featuresBefore(SEASON, 1, at);
  assert.equal(before.played, 3, "trận đá đúng giờ mốc không tính");
  const future = SEASON.map((m) => (m.kickoff_at >= at ? { ...m, status: "finished", home_score: 9, away_score: 9 } : m));
  assert.deepEqual(featuresBefore(future, 1, at), before, "đổi kết quả tương lai không đổi dữ kiện quá khứ");
  assert.deepEqual(featuresBefore([...SEASON].reverse(), 1, at), before, "không phụ thuộc thứ tự đầu vào");
});

test("điểm so với kỳ vọng của Radar AI chỉ tính trên trận có xác suất", () => {
  const p = new Map(SEASON.slice(0, 5).map((m) => [m.id, { p_home: 0.5, p_draw: 0.3, p_away: 0.2 }]));
  // Kỳ vọng: nhà 1,8 ×3 trận, khách 0,9 ×2 trận = 7,2. Thực tế 10 điểm.
  assert.equal(featuresBefore(SEASON, 1, day(30), p).values.vs_model, 2.8);
  assert.equal(featuresBefore(SEASON, 1, day(30), new Map()).values.vs_model, undefined);
});

test("độ khó lịch: phong độ của đối thủ, không tính trận gặp chính đội đang xét", () => {
  const many = [...SEASON.slice(0, 5), game(25, 7, 1, [0, 0]), game(26, 8, 1, [0, 0]), game(27, 9, 1, [0, 0]), game(1, 7, 8, [1, 0]), game(2, 9, 7, [0, 0])];
  // Năm đối thủ gần nhất: 5, 6, 7, 8, 9. Ngoài trận gặp đội 1: đội 5 có 1 trận hoà (1), đội 6 không có trận, đội 7 thắng + hoà (2), đội 8 thua (0), đội 9 hoà (1).
  assert.equal(featuresBefore(many, 1, day(30)).values.schedule5, 1);
});

test("dữ kiện đáng nói: chỉ lấy con số ở đầu hoặc cuối giải, bàn thua thì thấp là tốt", () => {
  const league: TeamFeatures[] = Array.from({ length: 10 }, (_, k) => ({ team_id: k + 1, played: 10, values: { ppg: 2.5 - k * 0.2, conceded: 0.5 + k * 0.1, rest_days: k } }));
  assert.deepEqual(standouts(league[0]!, league), [{ key: "ppg", value: 2.5, rank: 1, of: 10 }, { key: "conceded", value: 0.5, rank: 1, of: 10 }]);
  assert.deepEqual(standouts(league[4]!, league), [], "giữa bảng thì không có gì đáng nói");
  assert.deepEqual(standouts(league[9]!, league).map((s) => [s.key, s.rank]), [["ppg", 10], ["conceded", 10]]);
  assert.deepEqual(standouts(league[0]!, league.slice(0, 5)), [], "giải quá ít đội có số thì không xếp");
  assert.deepEqual(standoutFacts("vi", "Arsenal", standouts(league[0]!, league)).slice(0, 2), [{ label: "Điểm mỗi trận của Arsenal", value: "2,50" }, { label: "Thứ hạng trong giải: điểm mỗi trận của Arsenal", value: "1" }]);
  assert.equal(standoutFacts("en", "Arsenal", standouts(league[0]!, league))[3]!.label, "League rank: Arsenal goals conceded per match");
});

test("chủ đề kho tri thức rút từ dữ kiện đáng nói, không lặp", () => {
  assert.deepEqual(topicsOf([{ key: "home_ppg", value: 2, rank: 1, of: 20 }, { key: "away_ppg", value: 2, rank: 2, of: 20 }, { key: "vs_model", value: 7, rank: 1, of: 20 }]), ["sân nhà", "may rủi", "Radar AI"]);
  assert.deepEqual(topicsOf([]), []);
});

test("mọi dữ kiện trong sổ đăng ký có nhãn hai ngữ khác nhau", () => {
  for (const spec of Object.values(FEATURES)) assert.notEqual(spec.vi("X"), spec.en("X"));
});

test("dữ kiện cả giải: Radar Index và vị trí trên bảng chỉ dùng thứ có trước mốc", () => {
  const at = day(30);
  const ratings = [{ team_id: 1, as_of: day(10), rating: 1601.4 }, { team_id: 1, as_of: day(20), rating: 1622.6 }, { team_id: 1, as_of: at, rating: 1999 }, { team_id: 2, as_of: day(40), rating: 1500 }];
  let seenByRank: readonly FeatureMatch[] = [];
  const all = leagueFeaturesBefore([1, 2], SEASON, at, { ratings, rankOf: (prior) => { seenByRank = prior; return new Map([[1, 3]]); } });
  assert.equal(all[0]!.values.index, 1623, "điểm gần nhất trước mốc, không lấy điểm đúng mốc hay sau mốc");
  assert.equal(all[1]!.values.index, undefined);
  assert.equal(all[0]!.values.rank, 3);
  assert.equal(all[1]!.values.rank, undefined);
  assert.ok(seenByRank.length > 0 && seenByRank.every((m) => m.kickoff_at < at && m.status === "finished"));
  assert.deepEqual({ ...all[0]!.values, index: undefined, rank: undefined }, { ...featuresBefore(SEASON, 1, at).values, index: undefined, rank: undefined });
  assert.deepEqual(leagueFeaturesBefore([1], SEASON, at)[0], featuresBefore(SEASON, 1, at), "không có ngữ cảnh thì như hàm một đội");
});

test("vị trí trên bảng không vào điều đáng nói; Radar Index thì có", () => {
  const league: TeamFeatures[] = Array.from({ length: 10 }, (_, i) => ({ team_id: i + 1, played: 10, values: { rank: i + 1, index: 1700 - 10 * i } }));
  assert.deepEqual(standouts(league[0]!, league), [{ key: "index", value: 1700, rank: 1, of: 10 }]);
  assert.equal(standoutFacts("vi", "Arsenal", standouts(league[0]!, league))[0]!.label, "Radar Index của Arsenal trước trận");
  assert.equal(standoutFacts("vi", "Arsenal", standouts(league[0]!, league))[1]!.label, "Thứ hạng trong giải: Radar Index của Arsenal trước trận");
});

// Trang trận còn hai hàm riêng cho lịch thi đấu (ngày nghỉ, số trận 14 ngày). Bài thử này giữ chúng khớp với bộ dữ kiện chung:
// đổi cách đếm ở một nơi mà quên nơi kia thì hỏng ngay ở đây, thay vì hai con số lệch nhau trên trang.
test("ngày nghỉ và mật độ trận của trang trận khớp với bộ dữ kiện chung", async () => {
  const { recentLoad } = await import("./match-context.ts");
  const { restDays, before } = await import("./match-view.ts");
  const full = SEASON.map((m) => ({ ...m, round: null, kickoff_confirmed: true })) as never[];
  for (const d of [8, 15, 22, 25, 30, 40]) for (const team of [1, 2, 3]) {
    const at = day(d), f = featuresBefore(SEASON, team, at).values;
    const prior = before(full, { id: -1, kickoff_at: at } as never) as never[];
    assert.equal(recentLoad(prior, team, at), f.load14 ?? 0, `mật độ trận, đội ${team}, ngày ${d}`);
    assert.equal(restDays(prior, team, at) ?? undefined, f.rest_days, `ngày nghỉ, đội ${team}, ngày ${d}`);
  }
});
