import { outcomeProbabilities, scoreModel, topScorelines } from "../core/poisson.ts";
import type { Json } from "../core/result.ts";
import { expectedGoals, promotedRatings, updateRatings, type IndexParams, type RatedMatch, type TeamRating } from "../index/lucas-index.ts";

export type MatchModelParams = { index: IndexParams; per_point: number; rho: number };

/** Đọc `model_versions.params`. Thiếu hay sai kiểu thì ném lỗi: dự đoán sai còn tệ hơn không có dự đoán. */
export function parseMatchModelParams(json: Json): MatchModelParams {
  const obj = (v: Json | undefined): { [key: string]: Json } => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("Tham số mô hình trận không hợp lệ");
    return v;
  };
  const num = (o: { [key: string]: Json }, key: string): number => {
    const v = o[key];
    if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`Tham số mô hình trận thiếu ${key}`);
    return v;
  };
  const root = obj(json);
  const index = obj(root.index);
  return {
    index: {
      mean: num(index, "mean"), initial_sd: num(index, "initial_sd"), min_sd: num(index, "min_sd"),
      drift_per_day: num(index, "drift_per_day"), home_advantage: num(index, "home_advantage"),
    },
    per_point: num(root, "per_point"),
    rho: num(root, "rho"),
  };
}

/** Một mùa: mọi đội dự giải (kể cả đội chưa đá trận nào) và các trận đã xong. */
export type SeasonHistory = { team_ids: number[]; start: string; matches: RatedMatch[] };
export type Frequencies = { home: number; draw: number; away: number };
export type Strength = { ratings: Map<number, TeamRating>; base_home: number; base_away: number; frequencies: Frequencies; matches: number };

const MIN_MATCHES = 100;

/** Tỉ lệ chủ nhà thắng, hoà, khách thắng: mốc "không biết gì về hai đội". */
export function outcomeFrequencies(matches: Pick<RatedMatch, "home_score" | "away_score">[]): Frequencies {
  if (matches.length < MIN_MATCHES) throw new Error(`Cần ít nhất ${MIN_MATCHES} trận để tính tần suất, mới có ${matches.length}`);
  const count = (test: (gap: number) => boolean) => matches.filter((m) => test(m.home_score - m.away_score)).length / matches.length;
  return { home: count((g) => g > 0), draw: count((g) => g === 0), away: count((g) => g < 0) };
}

/**
 * Lucas Index của mọi đội sau một chuỗi mùa, cũ trước mới sau. Đội mới lên hạng bắt đầu ở mức trung bình của các đội vừa rời giải.
 * Số bàn trung bình và tần suất kết quả tính từ chính các trận đưa vào, không phải tham số.
 */
export function rateSeasons(seasons: SeasonHistory[], params: MatchModelParams): Strength {
  const table = new Map<number, TeamRating>();
  let previous: Set<number> | null = null;
  for (const season of seasons) {
    const now = new Set(season.team_ids);
    if (previous) {
      const last = previous;
      const gone = [...last].filter((t) => !now.has(t)).flatMap((t) => table.get(t) ?? []);
      const fresh = [...now].filter((t) => !last.has(t));
      if (fresh.length > 0 && gone.length > 0) for (const r of promotedRatings(fresh, gone, season.start, params.index)) table.set(r.team_id, r);
    }
    previous = now;
    const known = season.team_ids.flatMap((t) => table.get(t) ?? []);
    for (const r of updateRatings(known, season.matches, params.index).ratings) table.set(r.team_id, r);
  }
  const all = seasons.flatMap((s) => s.matches);
  const mean = (pick: (m: RatedMatch) => number) => all.reduce((sum, m) => sum + pick(m), 0) / all.length;
  return {
    ratings: table, frequencies: outcomeFrequencies(all), matches: all.length,
    base_home: mean((m) => m.home_score), base_away: mean((m) => m.away_score),
  };
}

export type MatchForecast = {
  p_home: number;
  p_draw: number;
  p_away: number;
  expected_goals: { home: number; away: number };
  scorelines: { home: number; away: number; p: number }[];
  home: { rating: number; sd: number };
  away: { rating: number; sd: number };
};

const clamp = (x: number) => Math.min(Math.max(x, 0.15), 6);

/** Xác suất thắng, hoà, thua và ba tỉ số dễ xảy ra nhất của một trận trên sân đội chủ nhà. */
export function forecastMatch(strength: Strength, homeId: number, awayId: number, params: MatchModelParams): MatchForecast {
  const home = strength.ratings.get(homeId);
  const away = strength.ratings.get(awayId);
  if (!home || !away) throw new Error(`Chưa có Index cho đội ${home ? awayId : homeId}`);
  const goals = expectedGoals(home.rating, away.rating, false, { base_home: strength.base_home, base_away: strength.base_away, per_point: params.per_point });
  const expected = { home: clamp(goals.home_goals), away: clamp(goals.away_goals) };
  const model = scoreModel(expected.home, expected.away, params.rho);
  return {
    ...outcomeProbabilities(model), expected_goals: expected, scorelines: topScorelines(model, 3),
    home: { rating: home.rating, sd: home.sd }, away: { rating: away.rating, sd: away.sd },
  };
}

/** Phần lý do lưu kèm dự đoán đã khoá, đủ để trang trận giải thích con số. */
export type ModelReasons = {
  home: { rating: number; sd: number };
  away: { rating: number; sd: number };
  expected_goals: { home: number; away: number };
  history: { seasons: number; matches: number };
  inputs_hash: string;
};
