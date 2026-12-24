import { pointDaysAgo, rangePosition, volatility, type SeriesPoint } from "../packages/engine/finance/stats.ts";
import type { Locale } from "./i18n.ts";
import { formatPeriod, formatValue, withUnit, type Indicator } from "./indicator-view.ts";

/** Các câu "đặt trong bối cảnh" của một chỉ số, tính từ chính chuỗi đang hiện trên trang. Thiếu dữ liệu cho câu nào thì bỏ câu đó. */
type Words = {
  title: string;
  note: string;
  range: (first: string, low: string, lowAt: string, high: string, highAt: string) => string;
  percentile: (share: number) => string;
  top: string;
  bottom: string;
  volatility: (days: number, daily: string, annual: string, history: string, calm: "calmer" | "livelier" | "same") => string;
};

const WORDS: Record<Locale, Words> = {
  vi: {
    title: "Đặt trong bối cảnh",
    note: "Sports Finance Radar tính từ số liệu của nguồn, trên đúng giai đoạn đang hiện ở biểu đồ. Không phải lời khuyên đầu tư.",
    range: (first, low, lowAt, high, highAt) => `Từ ${first} tới nay, mức thấp nhất là ${low} (${lowAt}) và cao nhất là ${high} (${highAt}).`,
    percentile: (s) => `Mức hiện tại cao hơn ${s}% số kỳ trong giai đoạn đó.`,
    top: "Mức hiện tại là cao nhất của giai đoạn đó.",
    bottom: "Mức hiện tại là thấp nhất của giai đoạn đó.",
    volatility: (d, daily, annual, history, calm) =>
      `Trong ${d} kỳ gần nhất, tỉ giá thay đổi điển hình ${daily}% mỗi ngày, tương đương ${annual}% một năm. ` +
      `Con số của cả giai đoạn là ${history}%, tức gần đây ${{ calmer: "yên ắng hơn thường lệ", livelier: "biến động mạnh hơn thường lệ", same: "ở mức thường lệ" }[calm]}.`,
  },
  en: {
    title: "In context",
    note: "Calculated by Sports Finance Radar from the source's figures, over the same period the chart shows. Not investment advice.",
    range: (first, low, lowAt, high, highAt) => `Since ${first}, the low was ${low} (${lowAt}) and the high was ${high} (${highAt}).`,
    percentile: (s) => `The current level is higher than ${s}% of readings in that period.`,
    top: "The current level is the highest of that period.",
    bottom: "The current level is the lowest of that period.",
    volatility: (d, daily, annual, history, calm) =>
      `Over the last ${d} readings the rate moved by a typical ${daily}% a day, or ${annual}% annualised. ` +
      `The figure for the whole period is ${history}%, so recent trading has been ${{ calmer: "calmer than usual", livelier: "livelier than usual", same: "about as usual" }[calm]}.`,
  },
};

export type Context = { title: string; note: string; sentences: string[] };
type Meta = Pick<Indicator, "unit" | "decimals" | "frequency">;

export function indicatorContext(points: SeriesPoint[], i: Meta, locale: Locale): Context | null {
  const w = WORDS[locale];
  const sentences: string[] = [];
  const range = rangePosition(points);
  if (range && range.min.value !== range.max.value) {
    const at = (p: SeriesPoint) => formatPeriod(p.period, i.frequency, locale);
    sentences.push(w.range(formatPeriod(range.first, i.frequency, locale), withUnit(range.min.value, i, locale), at(range.min), withUnit(range.max.value, i, locale), at(range.max)));
    const last = points.at(-1)!;
    sentences.push(last.value >= range.max.value ? w.top : last.value <= range.min.value ? w.bottom : w.percentile(Math.min(99, Math.max(1, Math.round(range.percentile * 100)))));
  }
  // Độ biến động chỉ có nghĩa với chuỗi giá theo ngày; lãi suất và tỉ lệ phần trăm thì không.
  const vol = i.unit !== "%" && i.frequency === "daily" ? volatility(points) : null;
  if (vol && vol.history_annual > 0) {
    const ratio = vol.annual / vol.history_annual;
    const pct = (x: number, d: number) => formatValue(x * 100, d, locale);
    sentences.push(w.volatility(vol.window, pct(vol.daily, 2), pct(vol.annual, 1), pct(vol.history_annual, 1), ratio < 0.85 ? "calmer" : ratio > 1.15 ? "livelier" : "same"));
  }
  return sentences.length > 0 ? { title: w.title, note: w.note, sentences } : null;
}

/** Các mốc so sánh thêm cho chuỗi theo ngày: khoảng một tháng và ba tháng trước. */
export function earlierPoints(points: SeriesPoint[], i: Pick<Indicator, "frequency">, maxGapDays: number): SeriesPoint[] {
  if (i.frequency !== "daily") return [];
  return [30, 91].flatMap((days) => pointDaysAgo(points, days, maxGapDays) ?? []);
}
