import type { Locale } from "./i18n.ts";

/**
 * Bảng dữ kiện của một đội NGAY TRƯỚC một thời điểm, tính từ tỉ số các trận của mùa.
 * Một hàm duy nhất cho mọi nơi dùng (gợi ý cho người viết, trang trận, mô hình sau này), nên số ở các nơi luôn khớp.
 * Quy tắc chống rò rỉ: chỉ dùng trận đã có kết quả và có giờ bóng lăn TRƯỚC mốc `at`. Sắp theo giờ bóng lăn, không theo số lượt.
 */
export type FeatureMatch = { id: number; kickoff_at: string; kickoff_confirmed?: boolean; status: string; home_team_id: number; away_team_id: number; home_score: number | null; away_score: number | null };
export type Shares = { p_home: number; p_draw: number; p_away: number };
export type FeatureKey = "ppg" | "form5" | "scored" | "conceded" | "clean" | "blank" | "home_ppg" | "away_ppg" | "rest_days" | "load14" | "schedule5" | "vs_model" | "index" | "rank";
export type TeamFeatures = { team_id: number; played: number; values: Partial<Record<FeatureKey, number>> };

/**
 * Sổ đăng ký: mỗi dữ kiện một dòng. `min`: số trận tối thiểu để con số có nghĩa. `better`: cao hay thấp là tốt; null là không có chiều tốt xấu.
 * Thêm dữ kiện mới thì thêm ở đây và trong `featuresBefore`, rồi tăng FEATURE_SET.
 */
export const FEATURE_SET = 3;
/** `quiet`: không đưa vào điều đáng nói (thứ hạng trên bảng đã có sẵn trong bảng dữ kiện của trận). */
type Spec = { min: number; better: "high" | "low" | null; digits: number; quiet?: true; vi: (n: string) => string; en: (n: string) => string };
export const FEATURES: Record<FeatureKey, Spec> = {
  ppg: { min: 3, better: "high", digits: 2, vi: (n) => `Điểm mỗi trận của ${n}`, en: (n) => `${n} points per match` },
  form5: { min: 5, better: "high", digits: 0, vi: (n) => `Điểm của ${n} trong 5 trận gần nhất`, en: (n) => `${n} points from the last 5 matches` },
  scored: { min: 3, better: "high", digits: 2, vi: (n) => `Bàn thắng mỗi trận của ${n}`, en: (n) => `${n} goals scored per match` },
  conceded: { min: 3, better: "low", digits: 2, vi: (n) => `Bàn thua mỗi trận của ${n}`, en: (n) => `${n} goals conceded per match` },
  clean: { min: 5, better: "high", digits: 0, vi: (n) => `Tỉ lệ trận sạch lưới của ${n} (%)`, en: (n) => `${n} clean-sheet rate (%)` },
  blank: { min: 5, better: "low", digits: 0, vi: (n) => `Tỉ lệ trận không ghi bàn của ${n} (%)`, en: (n) => `${n} share of matches without scoring (%)` },
  home_ppg: { min: 3, better: "high", digits: 2, vi: (n) => `Điểm mỗi trận sân nhà của ${n}`, en: (n) => `${n} points per home match` },
  away_ppg: { min: 3, better: "high", digits: 2, vi: (n) => `Điểm mỗi trận sân khách của ${n}`, en: (n) => `${n} points per away match` },
  rest_days: { min: 1, better: null, digits: 0, vi: (n) => `Số ngày nghỉ của ${n} trước trận`, en: (n) => `${n} days of rest before the match` },
  load14: { min: 1, better: null, digits: 0, vi: (n) => `Số trận của ${n} trong 14 ngày trước`, en: (n) => `${n} matches in the previous 14 days` },
  schedule5: { min: 8, better: null, digits: 2, vi: (n) => `Điểm mỗi trận trung bình của 5 đối thủ gần nhất của ${n}`, en: (n) => `Average points per match of ${n}'s last 5 opponents` },
  index: { min: 0, better: "high", digits: 0, vi: (n) => `Radar Index của ${n} trước trận`, en: (n) => `${n} Radar Index before the match` },
  rank: { min: 1, better: "low", digits: 0, quiet: true, vi: (n) => `Vị trí của ${n} trên bảng trước trận`, en: (n) => `${n} league position before the match` },
  vs_model: { min: 5, better: "high", digits: 1, vi: (n) => `Điểm của ${n} so với kỳ vọng của Radar AI`, en: (n) => `${n} points against Radar AI's expectation` },
};

const DAY = 86_400_000;
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
type Seen = { m: FeatureMatch; home: boolean; gf: number; ga: number; points: number };

function seen(matches: readonly FeatureMatch[], teamId: number, at: string): Seen[] {
  return matches
    .filter((m) => m.status === "finished" && m.home_score !== null && m.away_score !== null && m.kickoff_at < at && (m.home_team_id === teamId || m.away_team_id === teamId))
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id)
    .map((m) => {
      const home = m.home_team_id === teamId;
      const [gf, ga] = home ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!];
      return { m, home, gf, ga, points: gf > ga ? 3 : gf === ga ? 1 : 0 };
    });
}
/** Giờ bóng lăn đã chắc: trận đã đá, hoặc nguồn đã chốt giờ. Chưa chắc thì không nói số ngày nghỉ. */
export const isTimed = (m: Pick<FeatureMatch, "status" | "kickoff_confirmed">) => m.status === "finished" || m.kickoff_confirmed !== false;

/**
 * Mọi trận của đội trước mốc `at`, cả trận đã lên lịch mà chưa đá: xem trước trận ba tuần thì ngày nghỉ và mật độ vẫn đúng.
 * Chỉ đọc giờ bóng lăn (biết trước), không đọc kết quả, nên không rò rỉ. Trận hoãn, huỷ thì không tính.
 */
export const outingsBefore = <M extends Pick<FeatureMatch, "kickoff_at" | "status" | "home_team_id" | "away_team_id">>(matches: readonly M[], teamId: number, at: string): M[] =>
  matches.filter((m) => (m.home_team_id === teamId || m.away_team_id === teamId) && Date.parse(m.kickoff_at) < Date.parse(at) && m.status !== "postponed" && m.status !== "cancelled")
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));

const sum = (list: readonly Seen[], f: (s: Seen) => number) => list.reduce((t, s) => t + f(s), 0);
const ppgOf = (list: readonly Seen[]) => sum(list, (s) => s.points) / list.length;

/**
 * `expectations`: xác suất tính lại của mô hình cho từng trận (bảng `match_expectations`); không có thì không có `vs_model`.
 * `calendar`: lịch đầy đủ của giải, cho ngày nghỉ và mật độ trận; cần đưa vào khi `matches` đã lọc chỉ còn trận xong.
 */
export function featuresBefore(matches: readonly FeatureMatch[], teamId: number, at: string, expectations?: ReadonlyMap<number, Shares>, calendar: readonly FeatureMatch[] = matches): TeamFeatures {
  const list = seen(matches, teamId, at);
  const n = list.length;
  const values: TeamFeatures["values"] = {};
  const put = (key: FeatureKey, sample: number, value: () => number) => { if (sample >= FEATURES[key].min) values[key] = round(value(), FEATURES[key].digits); };
  put("ppg", n, () => ppgOf(list));
  put("form5", n, () => sum(list.slice(-5), (s) => s.points));
  put("scored", n, () => sum(list, (s) => s.gf) / n);
  put("conceded", n, () => sum(list, (s) => s.ga) / n);
  put("clean", n, () => (100 * list.filter((s) => s.ga === 0).length) / n);
  put("blank", n, () => (100 * list.filter((s) => s.gf === 0).length) / n);
  const home = list.filter((s) => s.home), away = list.filter((s) => !s.home);
  put("home_ppg", home.length, () => ppgOf(home));
  put("away_ppg", away.length, () => ppgOf(away));
  const time = new Date(at).getTime();
  const outings = outingsBefore(calendar, teamId, at), latest = outings.at(-1);
  if (latest && isTimed(latest)) put("rest_days", outings.length, () => Math.floor((time - Date.parse(latest.kickoff_at)) / DAY));
  put("load14", outings.length, () => outings.filter((m) => time - Date.parse(m.kickoff_at) <= 14 * DAY).length);
  // Độ khó lịch vừa qua: phong độ cả mùa (tới mốc) của năm đối thủ gần nhất, không tính các trận gặp chính đội này.
  put("schedule5", n, () => {
    const rivals = list.slice(-5).map((s) => seen(matches, s.home ? s.m.away_team_id : s.m.home_team_id, at).filter((r) => r.m.home_team_id !== teamId && r.m.away_team_id !== teamId));
    const usable = rivals.filter((r) => r.length > 0);
    return usable.reduce((t, r) => t + ppgOf(r), 0) / Math.max(1, usable.length);
  });
  if (expectations) {
    const priced = list.filter((s) => expectations.has(s.m.id));
    put("vs_model", priced.length, () => sum(priced, (s) => { const p = expectations.get(s.m.id)!; return s.points - (3 * (s.home ? p.p_home : p.p_away) + p.p_draw); }));
  }
  return { team_id: teamId, played: n, values };
}

/** Điểm Radar Index theo thời gian và vị trí trên bảng do nơi gọi đưa vào: mô-đun này không tự đọc cơ sở dữ liệu và không tự xếp bảng. */
export type LeagueContext = {
  expectations?: ReadonlyMap<number, Shares>;
  /** Lịch đầy đủ của giải, xem `featuresBefore`. */
  calendar?: readonly FeatureMatch[];
  /** Các điểm Radar Index đã lưu; chỉ điểm có `as_of` TRƯỚC mốc mới được dùng. */
  ratings?: readonly { team_id: number; as_of: string; rating: number }[];
  /** Xếp bảng từ các trận đã lọc sẵn (đã xong, trước mốc). Trả về hạng của từng đội đã đá ít nhất một trận. */
  rankOf?: (prior: readonly FeatureMatch[]) => ReadonlyMap<number, number>;
};

/**
 * Bảng dữ kiện của MỌI đội trong giải ngay trước mốc `at`, gồm cả hai dữ kiện cần nhìn cả giải: Radar Index trước trận và vị trí trên bảng.
 * Cùng quy tắc chống rò rỉ như `featuresBefore`: trận và điểm Radar Index có giờ từ mốc `at` trở đi không được dùng.
 */
export function leagueFeaturesBefore(teamIds: readonly number[], matches: readonly FeatureMatch[], at: string, context: LeagueContext = {}): TeamFeatures[] {
  const time = Date.parse(at);
  const prior = matches.filter((m) => m.status === "finished" && m.home_score !== null && m.away_score !== null && m.kickoff_at < at);
  const ranks = context.rankOf?.(prior);
  const latest = new Map<number, { t: number; rating: number }>();
  for (const r of context.ratings ?? []) {
    const t = Date.parse(r.as_of);
    if (t < time && t >= (latest.get(r.team_id)?.t ?? -Infinity)) latest.set(r.team_id, { t, rating: r.rating });
  }
  return teamIds.map((id) => {
    const f = featuresBefore(matches, id, at, context.expectations, context.calendar);
    const index = latest.get(id), rank = ranks?.get(id);
    if (index) f.values.index = round(index.rating, FEATURES.index.digits);
    if (rank !== undefined && f.played >= FEATURES.rank.min) f.values.rank = rank;
    return f;
  });
}

/**
 * Chủ đề của kho tri thức gắn với từng dữ kiện: khi một dữ kiện là điều đáng nói của trận, CMS gợi ý các mục kho có thẻ này.
 * Thẻ viết đúng như trong `kb_entries.tags` (so không dấu, không phân biệt hoa thường).
 */
export const FEATURE_TOPICS: Partial<Record<FeatureKey, readonly string[]>> = {
  home_ppg: ["sân nhà"], away_ppg: ["sân nhà"], rest_days: ["ngày nghỉ"], load14: ["ngày nghỉ", "lịch thi đấu"], schedule5: ["lịch thi đấu"],
  vs_model: ["may rủi", "Radar AI"], clean: ["phòng ngự"], conceded: ["phòng ngự"], scored: ["tấn công"], blank: ["tấn công"], form5: ["phong độ"], ppg: ["phong độ"], index: ["Radar AI"],
};
export const topicsOf = (list: readonly Standout[]): string[] => [...new Set(list.flatMap((s) => FEATURE_TOPICS[s.key] ?? []))];

/** Một dữ kiện kèm thứ hạng của nó trong giải (1 là tốt nhất theo `better`; dữ kiện không có chiều tốt xấu thì 1 là cao nhất). */
export type Standout = { key: FeatureKey; value: number; rank: number; of: number };

/**
 * Dữ kiện đáng nói của một đội: những con số đứng trong `edge` vị trí đầu hoặc cuối giải, xếp theo độ cực đoan.
 * Người viết được gợi ý điều nổi bật thật, không phải mọi con số. Đồng hạng thì lấy hạng tốt nhất chung.
 */
export function standouts(team: TeamFeatures, league: readonly TeamFeatures[], edge = 3): Standout[] {
  const out: (Standout & { extreme: number })[] = [];
  for (const key of Object.keys(FEATURES) as FeatureKey[]) {
    const value = team.values[key];
    if (value === undefined || FEATURES[key].better === null || FEATURES[key].quiet) continue;
    const all = league.map((t) => t.values[key]).filter((v): v is number => v !== undefined);
    if (all.length < 2 * edge + 2) continue;
    const ahead = all.filter((v) => (FEATURES[key].better === "low" ? v < value : v > value)).length;
    const behind = all.filter((v) => (FEATURES[key].better === "low" ? v > value : v < value)).length;
    if (ahead < edge || behind < edge) out.push({ key, value, rank: ahead + 1, of: all.length, extreme: Math.min(ahead, behind) });
  }
  return out.sort((a, b) => a.extreme - b.extreme).map((s) => ({ key: s.key, value: s.value, rank: s.rank, of: s.of }));
}

const RANK: Record<Locale, (label: string) => string> = { vi: (l) => `Thứ hạng trong giải: ${l.startsWith("Radar Index") ? l : `${l.charAt(0).toLowerCase()}${l.slice(1)}`}` /* tên riêng giữ chữ hoa */, en: (l) => `League rank: ${l}` };
/** Dòng cho "Bảng dữ kiện" của bài viết: mỗi dữ kiện đáng nói thành hai dòng, con số và thứ hạng của nó trong giải. */
export function standoutFacts(locale: Locale, name: string, list: readonly Standout[]): { label: string; value: string }[] {
  const number = (v: number, digits: number) => v.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return list.flatMap((s) => {
    const label = FEATURES[s.key][locale](name);
    return [{ label, value: number(s.value, FEATURES[s.key].digits) }, { label: RANK[locale](label), value: String(s.rank) }];
  });
}
