import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";
import { brier, outcomeOf, shareOf, type Outcome, type Shares } from "./match-view.ts";
import type { Match } from "./football-view.ts";

/** Trang Bảng điểm: chấm công khai các dự đoán. Hàm thuần, chữ theo từng ngôn ngữ. */
const PATHS: Record<Locale, string> = { vi: "/vi/bang-diem", en: "/en/scoreboard" };
export const scoreboardPath = (locale: Locale) => PATHS[locale];
export const scoreboardAlternates = (locale: Locale) => ({
  canonical: PATHS[locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[l]])), "x-default": PATHS[DEFAULT_LOCALE] },
});

export type Expectation = Shares & { match_id: number };

type Scored = Pick<Match, "id" | "status" | "home_score" | "away_score">;
const pair = <M extends Scored>(matches: M[], expectations: Expectation[]) => {
  const byId = new Map(expectations.map((e) => [e.match_id, e]));
  return matches.flatMap((match) => {
    const p = byId.get(match.id);
    const outcome = outcomeOf(match);
    return p && outcome ? [{ match, p, outcome }] : [];
  });
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export type Bin = { from: number; to: number; count: number; predicted: number; happened: number };
export type RetroScore = { count: number; brier: number; baseline: number; hit_rate: number; bins: Bin[] };

const MIN_MATCHES = 30;
const MIN_BIN = 20;
/**
 * Chấm mô hình trên các trận đã đá. Mốc so sánh: luôn đoán theo tần suất thắng, hoà, thua của chính các trận này
 * (mốc này được biết trước kết quả cả mùa, nên thắng được nó là thật).
 * `bins`: gom mọi cặp (xác suất, có xảy ra không) theo khoảng 20 điểm phần trăm; khoảng có dưới 20 cặp thì bỏ.
 */
export function retroScore(matches: Match[], expectations: Expectation[]): RetroScore | null {
  const played = pair(matches, expectations);
  if (played.length < MIN_MATCHES) return null;
  const share = (o: Outcome) => played.filter((x) => x.outcome === o).length / played.length;
  const base: Shares = { p_home: share("home"), p_draw: share("draw"), p_away: share("away") };
  const calls = played.flatMap(({ p, outcome }) => (["home", "draw", "away"] as const).map((o) => ({ p: shareOf(p, o), hit: o === outcome ? 1 : 0 })));
  const bins = [0, 0.2, 0.4, 0.6, 0.8].flatMap((from) => {
    const inside = calls.filter((c) => c.p >= from && (c.p < from + 0.2 || from === 0.8));
    return inside.length >= MIN_BIN ? [{ from, to: from + 0.2, count: inside.length, predicted: mean(inside.map((c) => c.p)), happened: mean(inside.map((c) => c.hit)) }] : [];
  });
  return {
    count: played.length, brier: mean(played.map((x) => brier(x.p, x.outcome))), baseline: mean(played.map((x) => brier(base, x.outcome))),
    hit_rate: mean(played.map((x) => (shareOf(x.p, x.outcome) >= Math.max(x.p.p_home, x.p.p_draw, x.p.p_away) ? 1 : 0))), bins,
  };
}

export type Health = { window_days: number; count: number; brier: number; baseline: number; /** Chênh lệch với mốc tính theo số lần sai số chuẩn; dương là Radar AI kém mốc. */ z: number; state: "ok" | "watch" | "few" };
const MIN_RECENT = 40;
/**
 * Mô hình có còn khớp thực tế trong những tuần gần đây không. Mốc là tần suất thắng, hoà, thua của mọi trận đã đá trong mùa.
 * Báo "watch" khi mô hình kém mốc vượt `alarm` lần sai số chuẩn (1,64 ≈ 5% báo nhầm khi mô hình thật ra chỉ ngang mốc), không phải mỗi khi kém một chút:
 * vài chục trận thì chênh lệch nhỏ chỉ là may rủi.
 */
export function modelHealth(matches: Match[], expectations: Expectation[], now: Date, days = 42, alarm = 1.64): Health {
  const played = pair(matches, expectations);
  const recent = played.filter((x) => now.getTime() - Date.parse(x.match.kickoff_at) <= days * 86_400_000);
  if (recent.length < MIN_RECENT) return { window_days: days, count: recent.length, brier: 0, baseline: 0, z: 0, state: "few" };
  const share = (o: Outcome) => played.filter((x) => x.outcome === o).length / played.length;
  const base: Shares = { p_home: share("home"), p_draw: share("draw"), p_away: share("away") };
  const model = recent.map((x) => brier(x.p, x.outcome));
  const ref = recent.map((x) => brier(base, x.outcome));
  const diff = model.map((m, k) => m - ref[k]!);
  const md = mean(diff);
  const se = Math.sqrt(mean(diff.map((d) => (d - md) ** 2)) / (diff.length - 1));
  const z = se > 0 ? md / se : 0;
  const round = (x: number) => Math.round(x * 1e4) / 1e4;
  return { window_days: days, count: recent.length, brier: round(mean(model)), baseline: round(mean(ref)), z: Math.round(z * 100) / 100, state: z > alarm ? "watch" : "ok" };
}

/** Một trận đã đá, rút gọn: xác suất của kết quả mô hình cho là dễ xảy ra nhất, và kết quả đó có xảy ra không. */
export type Favourite = { top: number; hit: 0 | 1; /** Giờ đá, để dựng lại thành tích tại một thời điểm đã qua. */ at?: string };
export function favourites(matches: (Scored & { kickoff_at?: string })[], expectations: Expectation[]): Favourite[] {
  return pair(matches, expectations).map(({ match, p, outcome }) => {
    const top = Math.max(p.p_home, p.p_draw, p.p_away);
    return { top, hit: shareOf(p, outcome) >= top ? 1 : 0, ...(match.kickoff_at && { at: match.kickoff_at }) };
  });
}

export type Track = { from: number; to: number; count: number; hit_rate: number };
/**
 * Thành tích của mô hình ở đúng mức nghiêng của một trận: trong các trận đã đá mà kết quả được đánh giá cao nhất
 * nằm quanh `top` (±5 điểm phần trăm, không đủ trận thì nới ra ±10), kết quả đó xảy ra bao nhiêu phần.
 * Vẫn dưới `min` trận thì trả null: thà không nói còn hơn nói từ mẫu quá nhỏ.
 */
export function trackRecord(played: Favourite[], top: number, min = 40): Track | null {
  for (const half of [0.05, 0.1]) {
    const from = Math.max(0, top - half), to = Math.min(1, top + half);
    const inside = played.filter((f) => f.top >= from && f.top <= to);
    if (inside.length >= min) return { from, to, count: inside.length, hit_rate: mean(inside.map((f) => f.hit)) };
  }
  return null;
}

export type Upset = { match: Match; outcome: Outcome; p: number };
/** Những kết quả mô hình cho xác suất thấp nhất mà vẫn xảy ra. */
export function upsets(matches: Match[], expectations: Expectation[], count = 5): Upset[] {
  return pair(matches, expectations).map((x) => ({ match: x.match, outcome: x.outcome, p: shareOf(x.p, x.outcome) }))
    .sort((a, b) => a.p - b.p || Date.parse(b.match.kickoff_at) - Date.parse(a.match.kickoff_at)).slice(0, count);
}

export type LuckRow = { team_id: number; played: number; points: number; expected: number; diff: number };
/**
 * Điểm thật so với điểm kỳ vọng (3 × xác suất thắng + xác suất hoà, cộng qua các trận đã đá).
 * Dương = được nhiều điểm hơn mức mô hình chờ đợi. Đó có thể là may, cũng có thể là mô hình đánh giá thấp đội.
 */
export function luckTable(matches: Match[], expectations: Expectation[]): LuckRow[] {
  const rows = new Map<number, LuckRow>();
  const add = (team_id: number, points: number, expected: number) => {
    const r = rows.get(team_id) ?? { team_id, played: 0, points: 0, expected: 0, diff: 0 };
    rows.set(team_id, { team_id, played: r.played + 1, points: r.points + points, expected: r.expected + expected, diff: 0 });
  };
  for (const { match, p, outcome } of pair(matches, expectations)) {
    add(match.home_team_id, outcome === "home" ? 3 : outcome === "draw" ? 1 : 0, 3 * p.p_home + p.p_draw);
    add(match.away_team_id, outcome === "away" ? 3 : outcome === "draw" ? 1 : 0, 3 * p.p_away + p.p_draw);
  }
  return [...rows.values()].map((r) => ({ ...r, diff: r.points - r.expected })).sort((a, b) => b.diff - a.diff || a.team_id - b.team_id);
}

/** Dưới mức này tỉ lệ đoán đúng chỉ là may rủi: một trận đúng đã thành "100%". */
export const HIT_RATE_MIN = 30;
export type Total = { source: string; scored: number; brier: number; hit_rate: number };

/** Một khoảng 20 điểm phần trăm của các xác suất đã khoá (migration 0066). `bin` từ 0 tới 4. */
export type LockedBin = { source: string; bin: number; calls: number; said_sum: number; happened: number };
/** Chưa đủ từng này trận đã chấm thì chưa vẽ độ khớp trên dự đoán đã khoá. */
export const LOCKED_CALIBRATION_MIN = 150;
/** Độ khớp của một nguồn trên dự đoán đã khoá, cùng dạng với phép tính lại. Rỗng khi chưa đủ trận; khoảng dưới 20 xác suất thì bỏ. */
export function lockedBins(rows: readonly LockedBin[], source: string): Bin[] {
  const mine = rows.filter((r) => r.source === source);
  if (mine.reduce((n, r) => n + r.calls, 0) < LOCKED_CALIBRATION_MIN * 3) return [];
  return mine.filter((r) => r.calls >= MIN_BIN).sort((x, y) => x.bin - y.bin)
    .map((r) => ({ from: r.bin / 5, to: (r.bin + 1) / 5, count: r.calls, predicted: r.said_sum / r.calls, happened: r.happened / r.calls }));
}

/** Radar AI so với bài đọc ngày trên cùng trận (migration 0066). `model_better_by` dương là Radar AI tốt hơn. */
export type Duel = { matches: number; brier_model: number; brier_mystic: number; model_better_by: number; standard_error: number | null };
export const DUEL_MIN = 100;
/** `clear`: khoảng tin cậy 95% của chênh lệch không chứa 0. Rỗng khi chưa đủ trận ghép cặp. */
export function duelVerdict(d: Duel | null): (Duel & { margin: number; clear: boolean }) | null {
  if (!d || d.matches < DUEL_MIN || d.standard_error === null) return null;
  const margin = 1.96 * d.standard_error;
  return { ...d, margin, clear: Math.abs(d.model_better_by) > margin };
}

/** Điểm của dự đoán đã khoá gộp theo nguồn, giải và tuần (migration 0064). `week` là ngày thứ Hai, giờ UTC. */
export type ScoreGroup = { source: string; league: string; week: string; scored: number; brier_sum: number; hits: number };
/** Chưa đủ từng này trận đã chấm thì chưa tách theo giải và theo tuần: ít hơn thì con số chỉ là nhiễu. */
export const BREAKDOWN_MIN = 50;
/** Một giải hay một tuần cần từng này trận mới hiện Brier. */
export const CELL_MIN = 20;
/** Brier của người đoán đều ba kết quả. */
export const EVEN_BRIER = 2 / 3;
export type ScoreCell = { key: string; scored: number; brier: number | null; hit_rate: number | null };
export type SportRecord = { n: number; hit: number; brier: number };
export type SportScore<L> = SportRecord & { sport: string; /** Điểm Brier khi đoán đều mọi kết quả: ba kết quả ở môn có hoà, hai ở môn còn lại. */ even: number; leagues: (SportRecord & { league: L })[] };
/** Môn mà Radar AI tính cả khả năng hoà. */
const HAS_DRAW = new Set(["football", "handball", "rugby"]);

/** Gộp số chấm của từng giải theo môn, giữ thứ tự môn đưa vào; giải nhiều trận đứng trước. Môn chưa có trận nào được chấm thì bỏ. */
export function sportScores<L extends { sport: string; radar: { record: SportRecord | null } | null }>(leagues: readonly L[]): SportScore<L>[] {
  return [...new Set(leagues.map((l) => l.sport))].flatMap((sport) => {
    const rows = leagues.flatMap((league) => { const r = league.radar?.record; return league.sport === sport && r && r.n > 0 ? [{ league, n: r.n, hit: r.hit, brier: r.brier }] : []; }).sort((a, b) => b.n - a.n);
    const n = rows.reduce((sum, r) => sum + r.n, 0);
    return n === 0 ? [] : [{ sport, even: HAS_DRAW.has(sport) ? EVEN_BRIER : 1 / 2, n, hit: rows.reduce((sum, r) => sum + r.hit, 0), brier: rows.reduce((sum, r) => sum + r.brier * r.n, 0) / n, leagues: rows }];
  });
}

const cells = (groups: readonly ScoreGroup[], by: (g: ScoreGroup) => string): ScoreCell[] => {
  const sum = new Map<string, { scored: number; brier: number; hits: number }>();
  for (const g of groups) {
    const c = sum.get(by(g)) ?? { scored: 0, brier: 0, hits: 0 };
    sum.set(by(g), { scored: c.scored + g.scored, brier: c.brier + g.brier_sum, hits: c.hits + g.hits });
  }
  return [...sum].map(([key, c]) => ({ key, scored: c.scored, brier: c.scored >= CELL_MIN ? c.brier / c.scored : null, hit_rate: c.scored >= CELL_MIN ? c.hits / c.scored : null }));
};
/** Thành tích của một nguồn theo giải (nhiều trận trước) và theo tuần (mới trước, tối đa `weeks` tuần). Rỗng khi chưa đủ `BREAKDOWN_MIN` trận. */
export function breakdown(groups: readonly ScoreGroup[], source: string, weeks = 8): { leagues: ScoreCell[]; weeks: ScoreCell[] } | null {
  const mine = groups.filter((g) => g.source === source && g.scored > 0);
  if (mine.reduce((n, g) => n + g.scored, 0) < BREAKDOWN_MIN) return null;
  return {
    leagues: cells(mine, (g) => g.league).sort((x, y) => y.scored - x.scored || x.key.localeCompare(y.key)),
    weeks: cells(mine, (g) => g.week).sort((x, y) => y.key.localeCompare(x.key)).slice(0, weeks),
  };
}

/**
 * Tách tổng của một nguồn thành giải trong nước và Champions League. Trận cúp dùng thước so giữa các giải, ít được kiểm hơn,
 * nên không để hai loại lẫn trong một con số. Rỗng khi chưa có trận cúp nào được chấm: lúc đó hàng tổng đã là giải trong nước.
 */
export function cupSplit(groups: readonly ScoreGroup[], source: string): { key: "domestic" | "cup"; scored: number; brier: number; hit_rate: number }[] {
  const total = (key: "domestic" | "cup") => {
    const mine = groups.filter((g) => g.source === source && g.scored > 0 && (g.league === "champions-league") === (key === "cup"));
    const sum = (of: (g: ScoreGroup) => number) => mine.reduce((n, g) => n + of(g), 0);
    const scored = sum((g) => g.scored);
    return scored > 0 ? [{ key, scored, brier: sum((g) => g.brier_sum) / scored, hit_rate: sum((g) => g.hits) / scored }] : [];
  };
  const cup = total("cup");
  return cup.length > 0 ? [...total("domestic"), ...cup] : [];
}

type Words = {
  domestic: string;
  title: string;
  metaTitle: string;
  description: string;
  intro: string;
  officialTitle: string;
  lockedCalibration: string; lockedCalibrationIntro: string; duelTitle: string; duel: (n: number, model: string, mystic: string, gap: string, margin: string, clear: boolean, modelAhead: boolean) => string;
  sports: { title: string; intro: string; league: string; hits: string; total: string; versus: (brier: string, even: string) => string; note: string };
  byLeague: string; byWeek: string; leagueCol: string; weekCol: string; matchesCol: string; vsEven: string; notEnough: (min: number) => string; breakdownNote: string;
  officialIntro: string;
  officialEmpty: string;
  sources: Record<"model" | "mystic", string>;
  source: string; scored: string; brier: string; hitRate: string;
  ledger: string;
  retroTitle: string;
  retroIntro: (n: number) => string;
  retroVerdict: (brier: string, baseline: string, better: boolean) => string;
  recent: (weeks: number, n: number, brier: string, baseline: string, watch: boolean) => string;
  retroHit: (pct: number) => string;
  retroCaveat: string;
  calibrationTitle: string;
  calibrationIntro: string;
  binRange: (from: number, to: number) => string;
  said: string; happened: string; calls: string; perfect: string; point: (said: number, happened: number, count: number) => string;
  upsetsTitle: string;
  upsetsIntro: string;
  upset: (winner: string | null, pct: string) => string;
  luckTitle: string;
  luckIntro: string;
  team: string; played: string; points: string; expected: string; diff: string; league: string; baseline: string;
  luckNote: string;
  brierHelp: string;
  few: (n: number, min: number) => string;
  none: string;
};

const WORDS: Record<Locale, Words> = {
  vi: {
    title: "Bảng điểm", metaTitle: "Bảng điểm: Radar AI dự đoán đúng tới đâu", domestic: "Giải trong nước",
    description: "Sports Finance Radar chấm công khai dự đoán của chính mình: Radar AI đúng tới đâu, bài đọc huyền học đúng tới đâu, kết quả nào bất ngờ nhất.",
    intro: "Mọi dự đoán trên Sports Finance Radar đều được chấm với kết quả thật. Trang này đăng cả khi con số không đẹp.",
    officialTitle: "Dự đoán đã khoá",
    lockedCalibration: "Độ khớp trên dự đoán đã khoá",
    lockedCalibrationIntro: "Cùng phép so như phần kiểm lại bên dưới, nhưng chỉ trên các xác suất đã khoá trước giờ bóng lăn.",
    duelTitle: "Radar AI so với bài đọc ngày, trên cùng trận",
    duel: (n, model, mystic, gap, margin, clear, modelAhead) => `Trên ${n} trận cả hai cùng được chấm: Radar AI ${model}, bài đọc ngày ${mystic}. Chênh lệch ${gap} ± ${margin} (khoảng tin cậy 95%). ${clear ? (modelAhead ? "Radar AI tốt hơn rõ ràng." : "Bài đọc ngày tốt hơn rõ ràng.") : "Chưa phân biệt được hai bên: khoảng này còn chứa 0."}`,
    sports: {
      title: "Các giải và môn khác", intro: "Dự đoán khoá trước giờ đấu ở các giải bóng đá ngoài bảng trên và ở các môn khác. Chấm sau mỗi trận, chỉ tính mùa đang diễn ra của từng giải.",
      league: "Giải", hits: "Đoán đúng", total: "Cộng", versus: (b, e) => `Brier ${b}; đoán đều các kết quả thì được ${e}.`,
      note: "Không gộp với bảng trên: nhiều môn hiếm khi hoặc không có hoà nên dễ đoán trúng hơn bóng đá. Dưới một trăm trận thì chưa đủ để kết luận.",
    },
    byLeague: "Radar AI theo giải", byWeek: "Radar AI theo tuần", leagueCol: "Giải", weekCol: "Tuần từ", matchesCol: "Trận", vsEven: "So với đoán đều",
    notEnough: (min) => `chưa đủ ${min} trận`,
    breakdownNote: "Số âm ở cột cuối nghĩa là tốt hơn người đoán đều ba kết quả. Một giải hay một tuần ít trận thì con số dao động mạnh; đừng kết luận từ một dòng.",
    officialIntro: "Chỉ tính những dự đoán được khoá trước giờ bóng lăn, có mã băm và nằm trong sổ cái công khai. Radar AI và bài đọc ngày được chấm riêng, bằng cùng một thước đo.",
    officialEmpty: "Chưa có dự đoán đã khoá nào được chấm. Dự đoán được khoá 96 giờ trước giờ bóng lăn và chấm ngay khi trận kết thúc; bảng này sẽ tự có số sau vòng đấu tới.",
    sources: { model: "Radar AI", mystic: "Bài đọc ngày (huyền học)" },
    source: "Nguồn", scored: "Số trận đã chấm", brier: "Điểm Brier", hitRate: "Đoán đúng kết quả",
    ledger: "Sổ cái công khai",
    retroTitle: "Kiểm lại Radar AI trên mùa này",
    retroIntro: (n) => `Với ${n} trận đã đá, chúng tôi tính lại xác suất trước trận bằng Radar AI hiện tại, mỗi trận chỉ dùng kết quả có trước ngày đá.`,
    retroVerdict: (b, base, better) => `Điểm Brier của Radar AI là ${b}; mốc "không biết gì về hai đội" là ${base}. ${better ? "Radar AI tốt hơn mốc này." : "Radar AI chưa tốt hơn mốc này."}`,
    recent: (w, n, b, base, watch) => `Riêng ${w} tuần gần nhất (${n} trận): Brier ${b}, mốc ${base}. ${watch ? "Radar AI đang kém mốc rõ rệt trong giai đoạn này, vượt mức có thể coi là may rủi; chúng tôi đang xem lại." : "Không có dấu hiệu Radar AI lệch khỏi thực tế."}`,
    retroHit: (pct) => `Kết quả Radar AI cho là dễ xảy ra nhất đã xảy ra ở ${pct}% số trận.`,
    retroCaveat: "Đây là phép tính lại sau, không phải dự đoán đã khoá: tham số Radar AI được chọn trên các mùa trước, nhưng không ai kiểm được chúng tôi đã không sửa gì. Vì vậy nó nằm ngoài bảng chính thức ở trên.",
    calibrationTitle: "Nói 30% thì có xảy ra 30% không",
    calibrationIntro: "Gom mọi xác suất Radar AI đưa ra (thắng, hoà, thua của từng trận) theo từng khoảng, rồi so với tần suất thật. Hai cột càng gần nhau thì Radar AI càng đáng tin.",
    binRange: (from, to) => `${from}–${to}%`,
    said: "Radar AI nói", happened: "Thực tế", calls: "Số lần", perfect: "Nói đúng", point: (said, happened, count) => `Radar AI nói ${said}%, thực tế ${happened}% (${count} lần)`,
    upsetsTitle: "Kết quả bất ngờ nhất mùa",
    upsetsIntro: "Những kết quả Radar AI cho ít khả năng nhất mà vẫn xảy ra.",
    upset: (winner, pct) => (winner ? `${winner} thắng: Radar AI cho ${pct}` : `Hoà: Radar AI cho ${pct}`),
    luckTitle: "Điểm thật so với điểm kỳ vọng",
    luckIntro: "Điểm kỳ vọng = 3 × xác suất thắng + xác suất hoà, cộng qua các trận đã đá. Chênh lệch dương nghĩa là đội có nhiều điểm hơn mức Radar AI chờ đợi.",
    team: "Đội", played: "Trận", points: "Điểm", expected: "Kỳ vọng", diff: "Chênh lệch", league: "Giải", baseline: "Mốc",
    luckNote: "Chênh lệch lớn có thể là may rủi, cũng có thể là Radar AI đánh giá sai đội đó. Bảng này không phân biệt được hai điều ấy.",
    brierHelp: "Điểm Brier đo khoảng cách giữa xác suất đã nói và kết quả thật: 0 là hoàn hảo, càng thấp càng tốt. Đoán đều ba khả năng thì được 0,667.",
    few: (n, min) => `Mới chấm ${n} trận, còn quá ít để kết luận. Tỉ lệ đoán đúng sẽ hiện khi đủ ${min} trận.`,
    none: "Chưa đủ trận để chấm.",
  },
  en: {
    title: "Scoreboard", metaTitle: "Scoreboard: how accurate is Radar AI", domestic: "Domestic leagues",
    description: "Sports Finance Radar scores its own forecasts in public: how well Radar AI does, how well the mystic reading does, and which results were the biggest surprises.",
    intro: "Every forecast on Sports Finance Radar is scored against the real result. This page is published even when the numbers are unflattering.",
    officialTitle: "Locked forecasts",
    lockedCalibration: "Calibration on locked forecasts",
    lockedCalibrationIntro: "The same comparison as the retrospective check below, but only on probabilities locked before kick-off.",
    duelTitle: "Radar AI against the day reading, on the same matches",
    duel: (n, model, mystic, gap, margin, clear, modelAhead) => `On ${n} matches where both were scored: Radar AI ${model}, day reading ${mystic}. Difference ${gap} ± ${margin} (95% confidence interval). ${clear ? (modelAhead ? "Radar AI is clearly better." : "The day reading is clearly better.") : "The two cannot be told apart yet: the interval still includes 0."}`,
    sports: {
      title: "Other leagues and sports", intro: "Forecasts locked before the start in football leagues outside the table above and in other sports. Each is scored after the match and covers only that league's current season.",
      league: "League", hits: "Right calls", total: "Total", versus: (b, e) => `Brier ${b}; an even guess across the results scores ${e}.`,
      note: "Kept apart from the table above: many of these sports rarely or never end level, so they are easier to call than football. Fewer than a hundred matches is too few to draw conclusions.",
    },
    byLeague: "Radar AI by league", byWeek: "Radar AI by week", leagueCol: "League", weekCol: "Week of", matchesCol: "Matches", vsEven: "Against an even guess",
    notEnough: (min) => `fewer than ${min} matches`,
    breakdownNote: "A negative number in the last column means better than guessing all three results evenly. A league or week with few matches swings a lot; do not read much into a single row.",
    officialIntro: "Only forecasts locked before kick-off, hashed and written to the public ledger count here. Radar AI and the day reading are scored separately, by the same measure.",
    officialEmpty: "No locked forecast has been scored yet. Forecasts are locked 96 hours before kick-off and scored as soon as the match ends; this table will fill in after the next round.",
    sources: { model: "Radar AI", mystic: "Day reading (mystic)" },
    source: "Source", scored: "Matches scored", brier: "Brier score", hitRate: "Called the result",
    ledger: "Public ledger",
    retroTitle: "Checking Radar AI on this season",
    retroIntro: (n) => `For the ${n} matches played so far, we recalculated pre-match probabilities with the current Radar AI, each match using only results from before its match day.`,
    retroVerdict: (b, base, better) => `Radar AI's Brier score is ${b}; the "know nothing about the teams" baseline is ${base}. ${better ? "Radar AI beats the baseline." : "Radar AI does not beat the baseline yet."}`,
    recent: (w, n, b, base, watch) => `Over the last ${w} weeks alone (${n} matches): Brier ${b}, baseline ${base}. ${watch ? "Radar AI is clearly behind the baseline in this stretch, by more than luck would explain. We are reviewing it." : "No sign that Radar AI has drifted from reality."}`,
    retroHit: (pct) => `The outcome Radar AI rated likeliest happened in ${pct}% of matches.`,
    retroCaveat: "This is a recalculation after the fact, not a locked forecast: Radar AI's parameters were chosen on earlier seasons, but nobody can verify we changed nothing. That is why it sits outside the official table above.",
    calibrationTitle: "When it says 30%, does it happen 30% of the time?",
    calibrationIntro: "Every probability Radar AI gave (home win, draw, away win for each match) grouped by range and compared with how often it happened. The closer the two columns, the more Radar AI can be trusted.",
    binRange: (from, to) => `${from}–${to}%`,
    said: "Radar AI said", happened: "Happened", calls: "Calls", perfect: "Spot on", point: (said, happened, count) => `Radar AI said ${said}%, happened ${happened}% (${count} calls)`,
    upsetsTitle: "Biggest surprises of the season",
    upsetsIntro: "The results Radar AI rated least likely that happened anyway.",
    upset: (winner, pct) => (winner ? `${winner} won: Radar AI gave ${pct}` : `Draw: Radar AI gave ${pct}`),
    luckTitle: "Actual points against expected points",
    luckIntro: "Expected points = 3 × win probability + draw probability, summed over matches played. A positive gap means the team has more points than Radar AI expected.",
    team: "Team", played: "Played", points: "Points", expected: "Expected", diff: "Gap", league: "League", baseline: "Baseline",
    luckNote: "A large gap may be luck, or Radar AI may simply be wrong about that team. This table cannot tell the two apart.",
    brierHelp: "The Brier score measures the distance between the stated probabilities and what happened: 0 is perfect, lower is better. Giving all three outcomes an equal chance scores 0.667.",
    few: (n, min) => `Only ${n} ${n === 1 ? "match" : "matches"} scored so far, too few to conclude anything. The share of results called appears once ${min} matches are scored.`,
    none: "Not enough matches to score yet.",
  },
};

export const scoreboardText = (locale: Locale) => WORDS[locale];
