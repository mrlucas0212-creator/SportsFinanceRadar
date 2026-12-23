import assert from "node:assert/strict";
import { test } from "node:test";
import type { RatedMatch } from "../index/lucas-index.ts";
import { forecastMatch, outcomeFrequencies, parseMatchModelParams, rateSeasons, rateTogether, type SeasonHistory } from "./predict.ts";

// Tham số và kết quả đều là giả, chỉ để thử cách tính.
const params = parseMatchModelParams({ index: { mean: 1500, initial_sd: 100, min_sd: 30, drift_per_day: 1, home_advantage: 50 }, per_point: 0.002, rho: -0.03 });
let id = 0;
/** Mùa vòng tròn hai lượt: đội có số nhỏ hơn luôn thắng 2–0, hai đội liền số thì hoà 1–1. */
function season(year: number, teams: number[]): SeasonHistory {
  const matches: RatedMatch[] = [];
  let day = 0;
  for (const h of teams) for (const a of teams) {
    if (h === a) continue;
    const near = Math.abs(h - a) === 1;
    matches.push({ match_id: ++id, kickoff_at: new Date(Date.UTC(year, 7, 1 + day++ / 4)).toISOString(), home_team_id: h, away_team_id: a,
      home_score: near ? 1 : h < a ? 2 : 0, away_score: near ? 1 : h < a ? 0 : 2, neutral: false });
  }
  return { team_ids: teams, start: `${year}-08-01T00:00:00.000Z`, matches };
}

test("đội thắng nhiều có Index cao hơn và được cho cửa trên", () => {
  const s = rateSeasons([season(2024, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])], params);
  assert.ok(s.ratings.get(1)!.rating > s.ratings.get(4)!.rating && s.ratings.get(4)!.rating > s.ratings.get(11)!.rating);
  const f = forecastMatch(s, 1, 8, params);
  assert.ok(Math.abs(f.p_home + f.p_draw + f.p_away - 1) < 1e-9);
  assert.ok(f.p_home > 0.6 && f.p_home > forecastMatch(s, 8, 1, params).p_home);
  assert.equal(f.scorelines.length, 3);
  assert.ok(f.expected_goals.home > f.expected_goals.away);
});

test("sân nhà có lợi khi hai đội ngang nhau", () => {
  const s = rateSeasons([season(2024, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])], params);
  s.ratings.set(8, { ...s.ratings.get(1)!, team_id: 8 });
  const f = forecastMatch(s, 1, 8, params);
  assert.ok(f.p_home > f.p_away);
});

test("đội mới lên hạng bắt đầu từ mức của đội vừa rời giải, không phải mức trung bình", () => {
  const first = season(2024, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const gone = rateSeasons([first], params).ratings.get(11)!.rating;
  const next: SeasonHistory = { team_ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], start: "2025-08-01T00:00:00.000Z", matches: [] };
  const s = rateSeasons([first, next], params);
  assert.equal(s.ratings.get(12)!.rating, gone);
  assert.ok(gone < 1500);
  assert.equal(s.ratings.get(12)!.sd, 100);
});

test("tần suất cộng lại bằng 1; quá ít trận thì từ chối", () => {
  const f = outcomeFrequencies(season(2024, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).matches);
  assert.ok(Math.abs(f.home + f.draw + f.away - 1) < 1e-9);
  assert.throws(() => outcomeFrequencies(season(2024, [1, 2, 3]).matches), /ít nhất/);
  assert.throws(() => forecastMatch(rateSeasons([season(2024, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])], params), 1, 99, params), /Chưa có Index/);
});

test("tham số thiếu hoặc sai kiểu thì ném lỗi", () => {
  assert.throws(() => parseMatchModelParams({ index: { mean: 1500 }, per_point: 0.002, rho: 0 }), /thiếu initial_sd/);
  assert.throws(() => parseMatchModelParams({ per_point: "0.002" }), /không hợp lệ/);
});

test("cúp liên giải: trận cúp nối hai giải vào một bảng điểm", () => {
  const game = (n: number, day: number, home: number, away: number, hs: number, as: number): RatedMatch => ({ match_id: n, kickoff_at: new Date(Date.UTC(2025, 7, day)).toISOString(), home_team_id: home, away_team_id: away, home_score: hs, away_score: as, neutral: false });
  // Hai giải, mỗi giải hai đội hoà nhau: chỉ nhìn giải thì bốn đội ngang nhau.
  const domestic = [game(1, 1, 1, 2, 1, 1), game(1, 2, 2, 1, 1, 1), game(1, 3, 11, 12, 1, 1), game(1, 4, 12, 11, 1, 1)];
  // Ở cúp, đội giải thứ nhất thắng đội giải thứ hai cả sân nhà lẫn sân khách, 25 lượt như vậy.
  const cup = Array.from({ length: 25 }, (_, k) => [game(1, 10 + k * 4, 1, 11, 3, 0), game(1, 11 + k * 4, 12, 2, 0, 2), game(2, 12 + k * 4, 11, 1, 0, 2), game(2, 13 + k * 4, 2, 12, 3, 1)]).flat();
  const s = rateTogether(domestic, cup, params);
  const r = (t: number) => s.ratings.get(t)!.rating;
  assert.ok(Math.min(r(1), r(2)) > 1500 && Math.max(r(11), r(12)) < 1500);
  // Số bàn và tần suất chỉ lấy từ trận cúp; mã trận trùng nhau giữa các nguồn không gây lỗi.
  assert.deepEqual([s.base_home, s.base_away, s.matches], [1.5, 1.25, 104]);
  assert.deepEqual(s.frequencies, { home: 0.5, draw: 0, away: 0.5 });
  // Đội dự cúp mà chưa đá trận nào: điểm trung bình, độ bất định tối đa; đội đã có điểm thì giữ nguyên.
  const fresh = rateTogether(domestic, cup, params, { team_ids: [1, 99], as_of: "2026-01-01T00:00:00.000Z" });
  assert.deepEqual(fresh.ratings.get(99), { team_id: 99, rating: 1500, sd: 100, as_of: "2026-01-01T00:00:00.000Z" });
  assert.equal(fresh.ratings.get(1)!.rating, r(1));
  const f = forecastMatch(s, 1, 12, params);
  assert.ok(f.p_home > f.p_away);
  assert.throws(() => rateTogether(domestic, cup.slice(0, 8), params), /Cần ít nhất 100 trận/);
});

test("tham số: rho ngoài khoảng an toàn của mô phỏng thì từ chối", () => {
  const params = (rho: number) => ({ index: { mean: 1500, initial_sd: 100, min_sd: 30, drift_per_day: 1, home_advantage: 50 }, per_point: 0.002, rho });
  assert.equal(parseMatchModelParams(params(-0.1)).rho, -0.1);
  for (const bad of [-0.13, 0.02]) assert.throws(() => parseMatchModelParams(params(bad)), /rho/);
});
