import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match } from "./football-view.ts";
import { duelVerdict, lockedBins, type LockedBin, BREAKDOWN_MIN, CELL_MIN, breakdown, cupSplit, type ScoreGroup, favourites, luckTable, modelHealth, retroScore, scoreboardPath, sportScores, trackRecord, upsets } from "./scoreboard-view.ts";

// Trận và xác suất là giả.
const m = (id: number, home: number, away: number, hs: number, as: number): Match => ({ id, round: "1", kickoff_at: new Date(Date.UTC(2026, 8, 1) + id * 86_400_000).toISOString(), kickoff_confirmed: true, status: "finished", home_team_id: home, away_team_id: away, home_score: hs, away_score: as, slug_vi: `t${id}`, slug_en: `t${id}` });
const e = (match_id: number, p_home: number, p_draw: number) => ({ match_id, p_home, p_draw, p_away: 1 - p_home - p_draw });

test("điểm kỳ vọng và chênh lệch: tổng chênh lệch của hai đội trong một trận không vượt quá phần điểm thật", () => {
  const rows = luckTable([m(1, 1, 2, 2, 0), m(2, 2, 1, 1, 1), { ...m(3, 1, 2, 0, 0), status: "scheduled", home_score: null, away_score: null }], [e(1, 0.5, 0.3), e(2, 0.4, 0.2), e(3, 0.5, 0.3)]);
  const one = rows.find((r) => r.team_id === 1)!;
  assert.deepEqual([one.played, one.points], [2, 4]);
  assert.ok(Math.abs(one.expected - (3 * 0.5 + 0.3 + 3 * 0.4 + 0.2)) < 1e-9);
  assert.equal(rows[0]!.team_id, 1, "xếp từ chênh lệch dương lớn nhất");
  assert.deepEqual(luckTable([m(1, 1, 2, 2, 0)], []), []);
});

test("kết quả bất ngờ: xác suất của điều đã xảy ra, thấp nhất trước", () => {
  const u = upsets([m(1, 1, 2, 0, 1), m(2, 3, 4, 1, 1), m(3, 5, 6, 3, 0)], [e(1, 0.7, 0.2), e(2, 0.5, 0.25), e(3, 0.8, 0.1)], 2);
  assert.deepEqual(u.map((x) => [x.match.id, x.outcome, Math.round(x.p * 100)]), [[1, "away", 10], [2, "draw", 25]]);
});

test("chấm lại Radar AI: Brier, mốc tần suất, tỉ lệ đoán đúng, hiệu chuẩn; quá ít trận thì không chấm", () => {
  // 40 trận: chủ nhà thắng 30, khách thắng 10; mô hình luôn nói 70/20/10.
  const matches = Array.from({ length: 40 }, (_, k) => (k < 30 ? m(k + 1, 1, 2, 1, 0) : m(k + 1, 1, 2, 0, 1)));
  const s = retroScore(matches, matches.map((x) => e(x.id, 0.7, 0.2)))!;
  assert.equal(s.count, 40);
  assert.ok(Math.abs(s.brier - (0.75 * (0.09 + 0.04 + 0.01) + 0.25 * (0.49 + 0.04 + 0.81))) < 1e-9);
  assert.ok(Math.abs(s.baseline - (0.75 * (0.0625 + 0.0625) + 0.25 * (0.5625 + 0.5625))) < 1e-9);
  assert.equal(s.hit_rate, 0.75);
  assert.deepEqual(s.bins.map((b) => [b.from, b.count, Math.round(b.predicted * 100), Math.round(b.happened * 100)]), [[0, 40, 10, 25], [0.2, 40, 20, 0], [0.6, 40, 70, 75]]);
  assert.equal(retroScore(matches.slice(0, 10), matches.map((x) => e(x.id, 0.7, 0.2))), null);
  assert.equal(scoreboardPath("vi"), "/vi/bang-diem");
});

test("thành tích theo mức nghiêng: chỉ đếm các trận nghiêng cỡ đó; mẫu nhỏ thì nới khoảng, vẫn nhỏ thì không nói", () => {
  const played = [
    ...Array.from({ length: 30 }, (_, k) => ({ top: 0.6, hit: (k < 21 ? 1 : 0) as 0 | 1 })),
    ...Array.from({ length: 20 }, (_, k) => ({ top: 0.68, hit: (k < 16 ? 1 : 0) as 0 | 1 })),
    ...Array.from({ length: 50 }, () => ({ top: 0.4, hit: 0 as const })),
  ];
  // ±5 quanh 60% chỉ có 30 trận (dưới 40) nên nới ra ±10 và gộp thêm 20 trận ở 68%.
  const wide = trackRecord(played, 0.6)!;
  assert.equal(wide.count, 50);
  assert.ok(Math.abs(wide.hit_rate - 37 / 50) < 1e-9);
  assert.ok(Math.abs(wide.from - 0.5) < 1e-9 && Math.abs(wide.to - 0.7) < 1e-9);
  const narrow = trackRecord(played, 0.4)!;
  assert.equal(narrow.count, 50);
  assert.ok(Math.abs(narrow.to - 0.45) < 1e-9);
  assert.equal(trackRecord(played, 0.9), null);
  assert.deepEqual(favourites([], []), []);
});

test("độ khớp gần đây: ít trận thì không kết luận; đoán đúng thì ổn; đoán ngược rõ rệt thì báo", () => {
  // 60 trận, mỗi ngày một trận từ 2/9/2026; đội nhà thắng hai phần ba số trận.
  const games = Array.from({ length: 60 }, (_, k) => m(k + 1, 1, 2, k % 3 === 0 ? 0 : 2, 1));
  const now = new Date(Date.UTC(2026, 8, 1) + 61 * 86_400_000);
  const good = games.map((g) => e(g.id, g.home_score! > g.away_score! ? 0.7 : 0.2, 0.1));
  const bad = games.map((g) => e(g.id, g.home_score! > g.away_score! ? 0.1 : 0.8, 0.1));
  assert.equal(modelHealth(games, good, now, 30).state, "few", "30 ngày chỉ có 30 trận");
  const ok = modelHealth(games, good, now, 42);
  assert.deepEqual([ok.state, ok.count, ok.window_days], ["ok", 42, 42]);
  assert.ok(ok.brier < ok.baseline && ok.z < 0);
  const off = modelHealth(games, bad, now, 42);
  assert.equal(off.state, "watch");
  assert.ok(off.brier > off.baseline && off.z > 1.64);
  // Kém mốc một chút trên vài chục trận chưa đủ để báo: mốc là tần suất, mô hình chỉ lệch nhẹ.
  const near = games.map((g) => e(g.id, 0.62, 0.02));
  assert.equal(modelHealth(games, near, now, 42).state, "ok");
});

test("tách theo giải và tuần chỉ khi đủ trận; ô ít trận không hiện Brier", () => {
  const g = (league: string, week: string, scored: number, brier_sum: number, hits: number, source = "model"): ScoreGroup => ({ source, league, week, scored, brier_sum, hits });
  assert.equal(breakdown([g("premier-league", "2026-12-21", BREAKDOWN_MIN - 1, 30, 20)], "model"), null);
  const out = breakdown([g("premier-league", "2026-12-21", 20, 12, 11), g("premier-league", "2026-12-28", 10, 7, 4), g("la-liga", "2026-12-28", 25, 15, 13), g("la-liga", "2026-12-28", 99, 1, 99, "mystic")], "model")!;
  assert.deepEqual(out.leagues.map((c) => [c.key, c.scored]), [["premier-league", 30], ["la-liga", 25]]);
  assert.equal(out.leagues[0]!.brier!.toFixed(4), (19 / 30).toFixed(4));
  assert.deepEqual(out.weeks.map((c) => [c.key, c.scored, c.brier === null]), [["2026-12-28", 35, false], ["2026-12-21", 20, false]]);
  const thin = breakdown([g("premier-league", "2026-12-21", 45, 27, 25), g("ligue-1", "2026-12-21", CELL_MIN - 1, 9, 9)], "model")!;
  assert.deepEqual(thin.leagues[1], { key: "ligue-1", scored: CELL_MIN - 1, brier: null, hit_rate: null });
});

test("độ khớp và so cặp trên dự đoán đã khoá chỉ hiện khi đủ trận", () => {
  const bin = (b: number, calls: number, said: number, happened: number, source = "model"): LockedBin => ({ source, bin: b, calls, said_sum: said * calls, happened });
  assert.deepEqual(lockedBins([bin(0, 100, 0.12, 11), bin(1, 200, 0.3, 62)], "model"), [], "dưới 150 trận (450 xác suất) thì chưa vẽ");
  const bins = lockedBins([bin(2, 150, 0.48, 75), bin(0, 120, 0.12, 12), bin(1, 200, 0.3, 62), bin(4, 5, 0.85, 5), bin(1, 999, 0.3, 300, "mystic")], "model");
  assert.deepEqual(bins.map((b) => [b.from, b.to, b.count]), [[0, 0.2, 120], [0.2, 0.4, 200], [0.4, 0.6, 150]]);
  assert.equal(bins[0]!.happened, 0.1);
  const d = { matches: 120, brier_model: 0.62, brier_mystic: 0.7, model_better_by: 0.08, standard_error: 0.03 };
  assert.equal(duelVerdict({ ...d, matches: 99 }), null);
  assert.equal(duelVerdict(d)!.clear, true);
  assert.equal(duelVerdict({ ...d, model_better_by: 0.05 })!.clear, false);
  assert.equal(duelVerdict({ ...d, standard_error: null }), null);
});

test("tách cúp khỏi giải trong nước: chưa có trận cúp thì không tách; có thì hai phần cộng lại đúng bằng tổng", () => {
  const g = (league: string, scored: number, brier_sum: number, hits: number, source = "model"): ScoreGroup => ({ source, league, week: "2027-01-18", scored, brier_sum, hits });
  assert.deepEqual(cupSplit([g("la-liga", 10, 6, 5)], "model"), []);
  const out = cupSplit([g("la-liga", 10, 6, 5), g("serie-a", 10, 5, 6), g("champions-league", 4, 3, 1), g("champions-league", 9, 9, 9, "mystic")], "model");
  assert.deepEqual(out, [{ key: "domestic", scored: 20, brier: 0.55, hit_rate: 0.55 }, { key: "cup", scored: 4, brier: 0.75, hit_rate: 0.25 }]);
});

test("số chấm các môn khác: gộp theo môn, Brier theo số trận, bỏ môn chưa chấm trận nào", () => {
  const l = (sport: string, slug: string, record: { n: number; hit: number; brier: number } | null) => ({ sport, slug, radar: { record } });
  const out = sportScores([l("football", "a", { n: 6, hit: 3, brier: 0.5 }), l("basketball", "b", { n: 10, hit: 6, brier: 0.4 }), l("basketball", "c", { n: 30, hit: 24, brier: 0.2 }), l("basketball", "d", null), l("volleyball", "e", null)]);
  assert.deepEqual(out.map((s) => [s.sport, s.n, s.hit, s.even, s.leagues.map((x) => x.league.slug)]), [["football", 6, 3, 2 / 3, ["a"]], ["basketball", 40, 30, 0.5, ["c", "b"]]]);
  assert.ok(Math.abs(out[1]!.brier - 0.25) < 1e-9);
  assert.deepEqual(sportScores([{ sport: "football", radar: null }]), []);
});
