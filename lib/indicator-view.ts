import type { Locale } from "./i18n.ts";

export type Point = { period: string; value: number };

export type Indicator = {
  slug_vi: string;
  slug_en: string;
  name_vi: string;
  name_en: string;
  description_vi: string;
  description_en: string;
  unit: string;
  decimals: number;
  frequency: "daily" | "monthly" | "yearly";
  transform: "none" | "yoy";
  source: { name: string; terms_url: string; attribution: string | null };
};

/** Khoảng cách tối đa giữa hai kỳ liền nhau; xa hơn thì đường biểu đồ phải đứt, không nối qua chỗ thiếu số. */
export const MAX_GAP_DAYS = { daily: 10, monthly: 45, yearly: 400 } as const;

export function financePath(locale: Locale, indicator?: Pick<Indicator, "slug_vi" | "slug_en">): string {
  const base = locale === "vi" ? "/vi/tai-chinh" : "/en/finance";
  return indicator ? `${base}/${locale === "vi" ? indicator.slug_vi : indicator.slug_en}` : base;
}

export function financeAlternates(locale: Locale, indicator?: Pick<Indicator, "slug_vi" | "slug_en">) {
  const vi = financePath("vi", indicator);
  return { canonical: financePath(locale, indicator), languages: { vi, en: financePath("en", indicator), "x-default": vi } };
}

const yearBefore = (period: string) => `${Number(period.slice(0, 4)) - 1}${period.slice(4)}`;

/** Mức thay đổi % so với đúng kỳ này năm trước. Thiếu một trong hai kỳ thì bỏ, không nội suy. */
export function yearOnYear(points: Point[]): Point[] {
  const byPeriod = new Map(points.map((p) => [p.period, p.value]));
  return points.flatMap(({ period, value }) => {
    const base = byPeriod.get(yearBefore(period));
    return base ? [{ period, value: (value / base - 1) * 100 }] : [];
  });
}

/** Kỳ gần nhất tính tới một năm trước kỳ cuối; dữ liệu ngày có thể rơi vào ngày nghỉ. */
export function pointYearAgo(points: Point[], maxGapDays: number): Point | null {
  const target = Date.parse(yearBefore(points.at(-1)!.period));
  const found = points.findLast((p) => Date.parse(p.period) <= target);
  return found && target - Date.parse(found.period) <= maxGapDays * 86_400_000 ? found : null;
}

/** Mốc tròn cho trục đứng, phủ hết dữ liệu. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || Math.abs(max) * 0.1 || 1;
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const first = Math.floor(min / step);
  const last = Math.max(Math.ceil(max / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

export function formatValue(value: number, decimals: number, locale: Locale): string {
  const rounded = Number(value.toFixed(decimals)) || 0; // tránh "-0,0"
  return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(rounded);
}

export function withUnit(value: number, i: Pick<Indicator, "unit" | "decimals">, locale: Locale): string {
  return `${formatValue(value, i.decimals, locale)}${i.unit === "%" ? "%" : ` ${i.unit}`}`;
}

export function formatPeriod(period: string, frequency: Indicator["frequency"], locale: Locale): string {
  const [y, m, d] = period.split("-");
  if (frequency === "yearly") return y!;
  if (locale === "vi") return frequency === "monthly" ? `tháng ${Number(m)}/${y}` : `${d}/${m}/${y}`;
  return new Intl.DateTimeFormat("en", {
    timeZone: "UTC", year: "numeric", month: frequency === "monthly" ? "long" : "short", ...(frequency === "daily" && { day: "numeric" }),
  }).format(new Date(period));
}

/**
 * Đường nối các kỳ trong khung 100×100. Đứt ở chỗ thiếu số; kỳ đứng lẻ giữa hai chỗ thiếu nằm trong `alone` để vẽ chấm.
 */
export function linePath(points: Point[], frequency: Indicator["frequency"], low: number, high: number) {
  const times = points.map((p) => Date.parse(p.period));
  const start = times[0]!;
  const range = times.at(-1)! - start || 1;
  const x = (i: number) => ((times[i]! - start) / range) * 100;
  const y = (v: number) => (1 - (v - low) / (high - low || 1)) * 100;
  const starts = (i: number) => i === 0 || times[i]! - times[i - 1]! > MAX_GAP_DAYS[frequency] * 86_400_000;
  return {
    x,
    y,
    d: points.map((p, i) => `${starts(i) ? "M" : "L"}${x(i).toFixed(3)} ${y(p.value).toFixed(3)}`).join(""),
    alone: points.flatMap((_, i) => (starts(i) && (i === points.length - 1 || starts(i + 1)) ? [i] : [])),
  };
}
