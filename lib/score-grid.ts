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
