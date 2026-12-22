import type { SeriesPoint } from "./stats.ts";

/**
 * Lãi suất thực "nhìn lại" theo tháng: lãi suất danh nghĩa trung bình của tháng trừ lạm phát so với cùng kỳ của chính tháng đó.
 * Đây là phép trừ đơn giản, không phải lãi suất thực theo kỳ vọng lạm phát. Tháng có ít hơn `minDays` ngày lãi suất thì bỏ,
 * để một tháng mới có vài ngày không bị coi như cả tháng.
 */
export function realRate(dailyRate: SeriesPoint[], monthlyInflation: SeriesPoint[], minDays = 10): SeriesPoint[] {
  const byMonth = new Map<string, number[]>();
  for (const p of dailyRate) {
    const month = p.period.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), p.value]);
  }
  return monthlyInflation.flatMap((p) => {
    const rates = byMonth.get(p.period.slice(0, 7)) ?? [];
    return rates.length >= minDays ? [{ period: p.period, value: rates.reduce((a, b) => a + b, 0) / rates.length - p.value }] : [];
  });
}
