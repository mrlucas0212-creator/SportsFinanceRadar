import type { Locale } from "./i18n.ts";
import { formatPeriod, formatValue, type Point } from "./indicator-view.ts";

/**
 * Số lạm phát kỳ tới, phần đã biết trước: phép so mười hai tháng chỉ còn thiếu mức tăng giá của đúng một tháng.
 * Đây là số học trên chỉ số gốc, không phải dự báo.
 */
export type NextInflation = {
  period: string;
  /** Lạm phát của kỳ mới nhất, %. */
  latest: number;
  /** Mức tăng giá của chính tháng tới, nhưng ở năm trước, %. Đây là phần sẽ rời khỏi phép so. */
  leaving: number;
  /** Lạm phát kỳ tới ứng với từng mức tăng giá trong tháng, %. */
  cases: { pace: number; rate: number }[];
};
const PACES = [-0.2, 0, 0.2, 0.4, 0.6];

const shift = (period: string, months: number) => {
  const n = Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1 + months;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}-01`;
};

/** Thiếu một trong ba tháng cần thiết thì trả null, không nội suy. */
export function nextInflation(level: Point[]): NextInflation | null {
  const last = level.at(-1);
  if (!last) return null;
  const at = new Map(level.map((p) => [p.period, p.value]));
  const period = shift(last.period, 1);
  const yearAgo = at.get(shift(period, -12));
  const before = at.get(shift(last.period, -12));
  if (!yearAgo || !before) return null;
  return {
    period, latest: (last.value / before - 1) * 100, leaving: (yearAgo / before - 1) * 100,
    cases: PACES.map((pace) => ({ pace, rate: ((last.value * (1 + pace / 100)) / yearAgo - 1) * 100 })),
  };
}

/** Số có dấu; số làm tròn về 0 thì không mang dấu. */
export const signed = (v: number, digits: number, locale: Locale) => {
  const r = Number(v.toFixed(digits));
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${formatValue(Math.abs(r), digits, locale)}%`;
};

type Words = { title: (month: string) => string; lead: (month: string) => string; leaving: (n: NextInflation) => string; pace: string; rate: (month: string) => string; note: string };
const month = (period: string, locale: Locale) => formatPeriod(period, "monthly", locale);
const yearBefore = (period: string) => shift(period, -12);

export const INFLATION_TEXT: Record<Locale, Words> = {
  vi: {
    title: (m) => `Con số ${m} sẽ ra sao?`,
    lead: (m) => `Lạm phát so với cùng kỳ gộp mức tăng giá của mười hai tháng. Với số ${m}, mười một tháng đã biết, chỉ còn thiếu giá đổi bao nhiêu trong chính tháng đó.`,
    leaving: (n) => {
      const old = month(yearBefore(n.period), "vi"), v = Number(n.leaving.toFixed(1));
      return `Tháng sắp rời khỏi phép so là ${old}, khi giá ${v === 0 ? "gần như đứng yên" : `${v > 0 ? "tăng" : "giảm"} ${formatValue(Math.abs(v), 1, "vi")}% so với tháng liền trước`}. Giá tăng nhanh hơn mức đó thì lạm phát đi lên, chậm hơn thì đi xuống.`;
    },
    pace: "Nếu giá trong tháng đổi", rate: (m) => `thì lạm phát ${m} là`,
    note: "Đây là phép tính từ chỉ số gốc của nguồn, không phải dự báo. Giá trong tháng là số chưa điều chỉnh mùa vụ, thường khác con số hằng tháng trên báo.",
  },
  en: {
    title: (m) => `What could the ${m} figure be?`,
    lead: (m) => `Year-on-year inflation adds up twelve months of price changes. For ${m}, eleven are already known. The only missing piece is how much prices moved in that month.`,
    leaving: (n) => {
      const old = month(yearBefore(n.period), "en"), v = Number(n.leaving.toFixed(1));
      return `The month about to drop out is ${old}, when prices ${v === 0 ? "barely moved" : `${v > 0 ? "rose" : "fell"} ${formatValue(Math.abs(v), 1, "en")}% from the month before`}. A faster rise than that lifts the annual rate; a slower one lowers it.`;
    },
    pace: "If prices in the month change by", rate: (m) => `${m} inflation would be`,
    note: "This is arithmetic on the source's index, not a forecast. The monthly change is not seasonally adjusted, so it usually differs from the monthly figure in the headlines.",
  },
};
