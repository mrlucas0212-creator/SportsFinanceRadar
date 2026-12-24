import { outcomeProbabilities, scoreModel } from "../packages/engine/core/poisson.ts";

export type ScoreGrid = {
  /** cells[h][a]: xác suất chủ nhà ghi h bàn, khách ghi a bàn, với h, a từ 0 tới `max`. */
  cells: number[][];
  max: number;
  /** Phần xác suất nằm ngoài bảng (có đội ghi nhiều hơn `max` bàn). */
  beyond: number;
  best: { home: number; away: number };
};

type Locked = { p_draw: number; expected: { home: number; away: number }; scoreline: { home: number; away: number; p: number }[] };

/**
 * Dựng lại bảng xác suất tỉ số của một dự đoán đã khoá. Bản khoá chỉ lưu bàn kỳ vọng, ba xác suất và ba tỉ số dễ xảy ra nhất;
 * hệ số chỉnh tỉ số thấp không nằm trong đó, nên tìm lại bằng cách dò cho khớp xác suất hoà (xác suất hoà tăng đều khi hệ số giảm).
 * Bảng dựng lại phải khớp ba tỉ số đã khoá trong 0,5 điểm phần trăm; không khớp thì trả null và trang không vẽ gì.
 */
export function scoreGrid(locked: Locked, max = 5): ScoreGrid | null {
  const { home, away } = locked.expected;
  const build = (rho: number) => {
    try {
      return scoreModel(home, away, rho);
    } catch {
      return null;
    }
  };
  let lo = -0.3, hi = 0.3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const m = build(mid);
    // rho ngoài khoảng hợp lệ thì thu hẹp về phía 0.
    if (!m) { if (mid < 0) lo = mid; else hi = mid; continue; }
    if (outcomeProbabilities(m).p_draw > locked.p_draw) lo = mid; else hi = mid;
  }
  const model = build((lo + hi) / 2);
  if (!model) return null;
  const at = (h: number, a: number) => model.p[h * model.size + a]!;
  if (Math.abs(outcomeProbabilities(model).p_draw - locked.p_draw) > 0.005) return null;
  if (locked.scoreline.some((s) => Math.abs(at(s.home, s.away) - s.p) > 0.005)) return null;
  const cells = Array.from({ length: max + 1 }, (_, h) => Array.from({ length: max + 1 }, (_, a) => at(h, a)));
  let best = { home: 0, away: 0 };
  for (let h = 0; h <= max; h++) for (let a = 0; a <= max; a++) if (cells[h]![a]! > cells[best.home]![best.away]!) best = { home: h, away: a };
  return { cells, max, beyond: Math.max(0, 1 - cells.flat().reduce((x, y) => x + y, 0)), best };
}

/** Các kịch bản của trận, cộng từ bảng xác suất tỉ số: nói bằng sự kiện, không theo mốc cá cược. */
export type Scenarios = { both_score: number; goalless: number; one_goal: number; home_by_two: number; away_by_two: number };
export function scenarios(grid: ScoreGrid): Scenarios {
  const sum = (test: (h: number, a: number) => boolean) => grid.cells.reduce((total, row, h) => total + row.reduce((t, p, a) => t + (test(h, a) ? p : 0), 0), 0);
  return {
    both_score: sum((h, a) => h > 0 && a > 0), goalless: grid.cells[0]![0]!, one_goal: sum((h, a) => Math.abs(h - a) === 1),
    home_by_two: sum((h, a) => h - a >= 2), away_by_two: sum((h, a) => a - h >= 2),
  };
}

type Lang = "vi" | "en";
export type ScenarioRow = { label: string; p: number };
/** Nhãn và xác suất của từng kịch bản, xếp từ dễ xảy ra nhất; kịch bản dưới 1% thì bỏ. */
export function scenarioRows(locale: Lang, s: Scenarios, names: { home: string; away: string }): ScenarioRow[] {
  const rows: [number, string, string][] = [
    [s.both_score, "Cả hai đội cùng ghi bàn", "Both sides score"],
    [s.goalless, "Trận không có bàn thắng", "No goals at all"],
    [s.one_goal, "Thắng thua chỉ cách nhau một bàn", "Decided by a single goal"],
    [s.home_by_two, `${names.home} thắng cách biệt từ hai bàn`, `${names.home} win by two or more`],
    [s.away_by_two, `${names.away} thắng cách biệt từ hai bàn`, `${names.away} win by two or more`],
  ];
  return rows.filter(([p]) => p >= 0.01).map(([p, vi, en]) => ({ label: locale === "vi" ? vi : en, p })).sort((a, b) => b.p - a.p);
}
export const SCENARIO_TITLE: Record<Lang, string> = { vi: "Các kịch bản của trận", en: "How the match could go" };
