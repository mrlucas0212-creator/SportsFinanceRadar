import { readFact, type SiteNumbers } from "./fact-read.ts";
import type { Locale } from "./i18n.ts";
import { brier, shareOf, type Outcome } from "./match-view.ts";
import type { Run, RunKind } from "./streaks.ts";

/**
 * Gợi ý "Bảng dữ kiện" cho người viết: các con số đang hiện trên trang của một trận hoặc một đội, mỗi dòng một số.
 * Người viết bấm một nút là có sẵn, nên số trong bài khớp số trên trang. Hàm thuần.
 */
export type Fact = { label: string; value: string };
export type SideFacts = { name: string; rank: number | null; played: number; points: number; goals_for: number; goals_against: number; runs: Run[] };
type Shares = { p_home: number; p_draw: number; p_away: number };

const WORDS = {
  vi: {
    rank: (n: string) => `Hạng của ${n}`, points: (n: string) => `Điểm của ${n}`, played: (n: string) => `Số trận đã đá của ${n}`,
    scored: (n: string) => `Bàn thắng của ${n}`, conceded: (n: string) => `Bàn thua của ${n}`,
    run: { wins: "Chuỗi thắng liên tiếp", unbeaten: "Chuỗi bất bại", losses: "Chuỗi thua liên tiếp", winless: "Chuỗi chưa thắng", clean: "Chuỗi sạch lưới", blank: "Chuỗi không ghi bàn" } satisfies Record<RunKind, string>,
    of: (what: string, n: string) => `${what} của ${n}`,
    win: (n: string) => `Xác suất ${n} thắng (Radar AI)`, draw: "Xác suất hoà (Radar AI)", goals: (n: string) => `Bàn kỳ vọng của ${n} (Radar AI)`,
    score: (h: string, a: string) => `Tỉ số ${h} – ${a}`, got: "Xác suất Radar AI dành cho kết quả đã xảy ra", exact: (s: string) => `Xác suất tỉ số ${s} (Radar AI)`, top: "Tỉ số Radar AI cho là dễ xảy ra nhất", brier: "Điểm Brier của dự đoán đã khoá",
    was: (label: string) => `${label} trước trận`, now: (label: string) => `${label} sau trận`,
  },
  en: {
    rank: (n: string) => `${n} league position`, points: (n: string) => `${n} points`, played: (n: string) => `${n} matches played`,
    scored: (n: string) => `${n} goals scored`, conceded: (n: string) => `${n} goals conceded`,
    run: { wins: "winning run", unbeaten: "unbeaten run", losses: "losing run", winless: "winless run", clean: "clean-sheet run", blank: "run without scoring" } satisfies Record<RunKind, string>,
    of: (what: string, n: string) => `${n} ${what}`,
    win: (n: string) => `Probability of a ${n} win (Radar AI)`, draw: "Probability of a draw (Radar AI)", goals: (n: string) => `${n} expected goals (Radar AI)`,
    score: (h: string, a: string) => `Score, ${h} v ${a}`, got: "Probability Radar AI gave the actual result", exact: (s: string) => `Probability of a ${s} score (Radar AI)`, top: "Score Radar AI rated most likely", brier: "Brier score of the locked forecast",
    was: (label: string) => `${label} before the match`, now: (label: string) => `${label} after the match`,
  },
} as const;

export function sideFacts(locale: Locale, s: SideFacts): Fact[] {
  const w = WORDS[locale];
  // Chưa đá trận nào thì chưa có hạng, điểm hay bàn thắng để nói.
  if (s.played === 0) return [];
  return [
    ...(s.rank !== null ? [{ label: w.rank(s.name), value: String(s.rank) }] : []),
    { label: w.points(s.name), value: String(s.points) },
    { label: w.played(s.name), value: String(s.played) },
    { label: w.scored(s.name), value: String(s.goals_for) },
    { label: w.conceded(s.name), value: String(s.goals_against) },
    ...s.runs.map((r) => ({ label: w.of(w.run[r.kind], s.name), value: String(r.length) })),
  ];
}

export function matchFacts(locale: Locale, home: SideFacts, away: SideFacts, forecast: (Shares & { expected_goals?: { home: number; away: number } }) | null): Fact[] {
  const w = WORDS[locale];
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  const one = (x: number) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return [
    ...sideFacts(locale, home), ...sideFacts(locale, away),
    ...(forecast ? [
      { label: w.win(home.name), value: pct(forecast.p_home) }, { label: w.draw, value: pct(forecast.p_draw) }, { label: w.win(away.name), value: pct(forecast.p_away) },
      ...(forecast.expected_goals ? [{ label: w.goals(home.name), value: one(forecast.expected_goals.home) }, { label: w.goals(away.name), value: one(forecast.expected_goals.away) }] : []),
    ] : []),
  ];
}

export type Score = { home: number; away: number };
export type LockedForecast = Shares & { scoreline: (Score & { p: number })[]; expected_goals?: Score };
export const scoreText = (s: Score) => `${s.home}–${s.away}`;
export const resultOf = (s: Score): Outcome => (s.home > s.away ? "home" : s.home < s.away ? "away" : "draw");

/**
 * Dữ kiện cho bài sau trận: kết quả, dự đoán đã khoá được chấm ra sao, và hai đội đổi thế nào.
 * Số "sau trận" chỉ tính các trận tới đúng giờ đá của trận này, nên tuần sau mở lại vẫn ra số cũ và đối chiếu được.
 * `after.rank` là null khi một trận muộn hơn cùng tối làm đổi hạng: dòng đó không được gợi ý.
 */
export function recapFacts(locale: Locale, score: Score, home: { before: SideFacts; after: SideFacts }, away: { before: SideFacts; after: SideFacts }, forecast: LockedForecast | null): Fact[] {
  const w = WORDS[locale];
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  const side = (s: { before: SideFacts; after: SideFacts }): Fact[] => [
    ...(s.before.rank !== null ? [{ label: w.was(w.rank(s.before.name)), value: String(s.before.rank) }] : []),
    ...sideFacts(locale, s.after).map((f) => ({ label: w.now(f.label), value: f.value })),
  ];
  const outcome = resultOf(score), exact = forecast?.scoreline.find((x) => x.home === score.home && x.away === score.away);
  const top = forecast?.scoreline.reduce<(Score & { p: number }) | null>((best, x) => (best === null || x.p > best.p ? x : best), null);
  return [
    { label: w.score(home.after.name, away.after.name), value: scoreText(score) },
    ...(forecast ? [
      { label: w.got, value: pct(shareOf(forecast, outcome)) },
      ...matchFacts(locale, { ...home.before, played: 0 }, { ...away.before, played: 0 }, forecast), // `played: 0`: chỉ lấy phần dự đoán
      ...(top ? [{ label: w.top, value: `${scoreText(top)} (${pct(top.p)})` }] : []),
      ...(exact && exact !== top ? [{ label: w.exact(scoreText(score)), value: pct(exact.p) }] : []),
      { label: w.brier, value: brier(forecast, outcome).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    ] : []),
    ...side(home), ...side(away),
  ];
}

/** Thêm gợi ý vào bảng đang có: dòng trùng nhãn thì cập nhật số, dòng người viết tự gõ thì giữ nguyên. */
export function mergeFacts<T extends Fact>(current: readonly T[], suggested: readonly Fact[]): (T | Fact)[] {
  const kept = current.filter((f) => f.label.trim() || f.value.trim());
  const fresh = new Map(suggested.map((f) => [f.label, f.value]));
  const updated = kept.map((f) => (fresh.has(f.label) ? { ...f, value: fresh.get(f.label)! } : f));
  const have = new Set(kept.map((f) => f.label));
  return [...updated, ...suggested.filter((f) => !have.has(f.label))];
}

/**
 * `match`: khớp số trên trang; `part`: số khớp nhưng dòng còn phần máy không kiểm được; `drift`: trang đang có số khác;
 * `off`: câu kể (đối đầu, phong độ) có điều không khớp, máy chỉ ra chỗ sai chứ không tự sửa được;
 * `manual`: trang không có số này, người duyệt phải tự đối chiếu.
 */
export type FactState = { state: "match" | "part" | "manual" } | { state: "drift"; now: string } | { state: "off"; why: string };
/** Số của trang tại một thời điểm: các dòng gợi ý (so theo nhãn) và bộ số thô (đọc hiểu nhãn tự đặt). */
export type SiteView = { facts: readonly Fact[]; numbers?: SiteNumbers | null };
/**
 * Đối chiếu bảng dữ kiện của bài với số trên trang. Bộ kiểm chỉ biết "số có trong bảng"; phép này cho biết bảng có đúng không.
 * Nhiều `views` là nhiều thời điểm đều được nhận: khớp một thời điểm là đủ. Lệch cả thì báo số của thời điểm đầu tiên.
 */
export function factStates(facts: readonly Fact[], views: readonly SiteView[], locale: Locale): FactState[] {
  const known = views.map((v) => new Map(v.facts.map((f) => [f.label.trim(), f.value.trim()])));
  return facts.map((f) => {
    const seen = views.map((v, i): FactState | null => {
      const now = known[i]!.get(f.label.trim());
      // Nhãn đã ghi đơn vị "(%)" thì người viết thêm dấu % vào giá trị cũng là cùng một số.
      const mine = f.value.trim(), given = /\(%\)/.test(f.label) && /^-?[\d.,]+\s?%$/.test(mine) ? mine.replace(/\s?%$/, "") : mine;
      if (now !== undefined) return now === given ? { state: "match" } : { state: "drift", now };
      return v.numbers && f.value.trim() ? readFact(f, v.numbers, locale) : null;
    });
    return seen.find((s) => s?.state === "match") ?? seen.find((s) => s?.state === "part") ?? seen.find((s) => s !== null) ?? { state: "manual" };
  });
}
