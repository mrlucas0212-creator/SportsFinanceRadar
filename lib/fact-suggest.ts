import type { Locale } from "./i18n.ts";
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
  },
  en: {
    rank: (n: string) => `${n} league position`, points: (n: string) => `${n} points`, played: (n: string) => `${n} matches played`,
    scored: (n: string) => `${n} goals scored`, conceded: (n: string) => `${n} goals conceded`,
    run: { wins: "winning run", unbeaten: "unbeaten run", losses: "losing run", winless: "winless run", clean: "clean-sheet run", blank: "run without scoring" } satisfies Record<RunKind, string>,
    of: (what: string, n: string) => `${n} ${what}`,
    win: (n: string) => `Probability of a ${n} win (Radar AI)`, draw: "Probability of a draw (Radar AI)", goals: (n: string) => `${n} expected goals (Radar AI)`,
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

/** Thêm gợi ý vào bảng đang có: dòng trùng nhãn thì cập nhật số, dòng người viết tự gõ thì giữ nguyên. */
export function mergeFacts(current: readonly Fact[], suggested: readonly Fact[]): Fact[] {
  const kept = current.filter((f) => f.label.trim() || f.value.trim());
  const fresh = new Map(suggested.map((f) => [f.label, f.value]));
  const updated = kept.map((f) => (fresh.has(f.label) ? { label: f.label, value: fresh.get(f.label)! } : f));
  const have = new Set(kept.map((f) => f.label));
  return [...updated, ...suggested.filter((f) => !have.has(f.label))];
}

/** `match`: trùng nhãn và trùng số với trang; `drift`: trang đang có số khác; `manual`: trang không có nhãn này, người duyệt phải tự đối chiếu. */
export type FactState = { state: "match" | "manual" } | { state: "drift"; now: string };
/** Đối chiếu bảng dữ kiện của bài với số đang có trên trang. Bộ kiểm chỉ biết "số có trong bảng"; phép này cho biết bảng có đúng không. */
export function factStates(facts: readonly Fact[], site: readonly Fact[]): FactState[] {
  const known = new Map(site.map((f) => [f.label.trim(), f.value.trim()]));
  return facts.map((f) => {
    const now = known.get(f.label.trim());
    return now === undefined ? { state: "manual" } : now === f.value.trim() ? { state: "match" } : { state: "drift", now };
  });
}
