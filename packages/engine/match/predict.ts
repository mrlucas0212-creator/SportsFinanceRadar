import { outcomeProbabilities, scoreModel, topScorelines } from "../core/poisson.ts";
import type { Json } from "../core/result.ts";
import { expectedGoals, promotedRatings, updateRatings, type IndexParams, type RatedMatch, type TeamRating } from "../index/lucas-index.ts";

export type MatchModelParams = { index: IndexParams; per_point: number; rho: number };

/** Đọc `model_versions.params`. Thiếu hay sai kiểu thì ném lỗi: dự đoán sai còn tệ hơn không có dự đoán. */
/** Mô phỏng chặn bàn kỳ vọng ở 8: ngoài khoảng này thì xác suất tỉ số thấp thành số âm và cả lượt chạy hỏng. */
const rho = (v: number): number => {
  if (v < -1 / 8 || v > 1 / 64) throw new Error("Tham số mô hình trận: rho ngoài khoảng an toàn");
  return v;
};

/** Mức cộng cho đội mới lên hạng: quá 300 điểm Index là đã lớn hơn khoảng cách đầu bảng với cuối bảng, chắc chắn là khai nhầm. */
const offset = (v: number): number => {
  if (Math.abs(v) > 300) throw new Error("Tham số mô hình trận: promoted_offset ngoài khoảng hợp lý");
  return v;
};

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
      ...(index.promoted_offset === undefined ? {} : { promoted_offset: offset(num(index, "promoted_offset")) }),
    },
    per_point: num(root, "per_point"),
    rho: rho(num(root, "rho")),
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
 * Radar Index của mọi đội sau một chuỗi mùa, cũ trước mới sau. Đội mới lên hạng bắt đầu ở mức trung bình của các đội vừa rời giải.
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

/**
 * Radar Index cho một giải cúp liên giải (Champions League): mọi trận của các giải quốc nội và của cúp đi chung một bảng điểm, theo thứ tự thời gian.
 * Trận cúp là cầu nối giữa các giải, nên không cần tham số "sức mạnh giải": mọi đội bắt đầu ở `mean`.
 * Số bàn trung bình và tần suất kết quả chỉ tính từ các trận cúp, vì sân nhà ở cúp khác ở giải.
 * `newcomers`: đội dự cúp mùa này; đội nào chưa đá trận nào trong lịch sử thì nhận `mean` với độ bất định tối đa, tính tại `as_of`.
 */
export function rateTogether(domestic: RatedMatch[], cup: RatedMatch[], params: MatchModelParams, newcomers: { team_ids: number[]; as_of: string } = { team_ids: [], as_of: "" }): Strength {
  // Mã trận của các mùa cũ lấy từ nhiều nơi nên có thể trùng: đánh số lại, giữ thứ tự thời gian.
  const ordered = [...domestic, ...cup].map((m, k) => ({ m, k })).sort((a, b) => Date.parse(a.m.kickoff_at) - Date.parse(b.m.kickoff_at) || a.k - b.k).map(({ m }, k) => ({ ...m, match_id: k + 1 }));
  const mean = (pick: (m: RatedMatch) => number) => cup.reduce((sum, m) => sum + pick(m), 0) / cup.length;
  const ratings = new Map(updateRatings([], ordered, params.index).ratings.map((r) => [r.team_id, r]));
  for (const team_id of newcomers.team_ids) if (!ratings.has(team_id)) ratings.set(team_id, { team_id, rating: params.index.mean, sd: params.index.initial_sd, as_of: newcomers.as_of });
  return {
    ratings, frequencies: outcomeFrequencies(cup), matches: ordered.length,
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
  /** Chỉ có ở trận cúp liên giải: Index tính chung với các giải quốc nội. `cup_matches`: số trận cúp trong lịch sử đó. */
  shared?: { leagues: number; cup_matches: number };
  inputs_hash: string;
};
