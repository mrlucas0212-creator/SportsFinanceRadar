import { createRng } from "../core/rng.ts";

export type ThresholdInput = {
  /** Giá trị theo thứ tự thời gian, mới nhất ở cuối: tỉ giá, giá hàng hoá. Phải dương. */
  values: number[];
  /** Số kỳ (ngày giao dịch) từ giá trị cuối tới lúc chốt câu hỏi. */
  horizon: number;
  thresholds: number[];
  /** Số biến động gần nhất dùng để rút mẫu. */
  window: number;
  seed: number;
  iterations: number;
};

/**
 * Xác suất giá trị lúc chốt cao hơn từng ngưỡng. Rút lại các biến động đã xảy ra, bỏ xu hướng trung bình:
 * mô hình nói "có thể dao động tới đâu", không đoán chiều lên hay xuống. Không phải khuyến nghị đầu tư.
 */
export function thresholdProbabilities(input: ThresholdInput): { threshold: number; p_above: number }[] {
  const { values, horizon, thresholds, window, seed, iterations } = input;
  if (values.some((v) => !(v > 0) || !Number.isFinite(v))) throw new Error("Giá trị phải dương");
  if (!Number.isInteger(horizon) || horizon < 1) throw new Error("Số kỳ phải là số nguyên dương");
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error("Số lần mô phỏng phải là số nguyên dương");
  if (!Number.isInteger(window) || window < 30 || values.length <= window) throw new Error("Cần ít nhất 30 biến động, và đủ dữ liệu cho cửa sổ");

  const recent = values.slice(-window - 1);
  const moves = recent.slice(1).map((v, i) => Math.log(v / recent[i]!));
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  const random = createRng(seed);
  const last = values.at(-1)!;
  const hits = thresholds.map(() => 0);
  for (let n = 0; n < iterations; n++) {
    let sum = 0;
    for (let k = 0; k < horizon; k++) sum += moves[Math.floor(random() * moves.length)]! - mean;
    const end = last * Math.exp(sum);
    thresholds.forEach((x, i) => {
      if (end > x) hits[i]! += 1;
    });
  }
  return thresholds.map((threshold, i) => ({ threshold, p_above: hits[i]! / iterations }));
}
