import assert from "node:assert/strict";
import { test } from "node:test";
import type { RatedMatch } from "../index/lucas-index.ts";
import { forecastMatch, outcomeFrequencies, parseMatchModelParams, rateSeasons, type SeasonHistory } from "./predict.ts";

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
