/** Số liệu dẫn xuất của một chuỗi theo thời gian. Hàm thuần: cùng đầu vào thì cùng kết quả. Chuỗi phải xếp từ cũ tới mới. */
export type SeriesPoint = { period: string; value: number };

export type RangePosition = {
  first: string;
  count: number;
  min: SeriesPoint;
  max: SeriesPoint;
  /** Tỉ lệ số kỳ trước đó có giá trị thấp hơn giá trị cuối (0–1). Kỳ bằng nhau tính một nửa. */
  percentile: number;
};

/** Giá trị cuối nằm ở đâu trong cả giai đoạn. Cần ít nhất `minCount` kỳ, không thì trả null. Cực trị trùng nhau lấy kỳ gần nhất. */
export function rangePosition(points: SeriesPoint[], minCount = 12): RangePosition | null {
  if (points.length < minCount) return null;
  const last = points.at(-1)!;
  let min = points[0]!;
  let max = points[0]!;
  let below = 0;
  let equal = 0;
  for (const p of points) {
    if (p.value <= min.value) min = p;
    if (p.value >= max.value) max = p;
  }
  for (const p of points.slice(0, -1)) {
    if (p.value < last.value) below++;
    else if (p.value === last.value) equal++;
  }
  return { first: points[0]!.period, count: points.length, min, max, percentile: (below + equal / 2) / (points.length - 1) };
}

const sd = (xs: number[]) => {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (xs.length - 1));
};

export type Volatility = { window: number; daily: number; annual: number; history_annual: number };
const TRADING_DAYS = 252;

/**
 * Độ biến động của một chuỗi giá theo ngày: độ lệch chuẩn của mức thay đổi log hằng ngày trong `window` kỳ cuối,
 * và của cả chuỗi để so. Chỉ dùng cho chuỗi giá dương (tỉ giá), không dùng cho lãi suất hay tỉ lệ phần trăm.
 */
export function volatility(points: SeriesPoint[], window = 30): Volatility | null {
  if (points.length < window * 3 || points.some((p) => !(p.value > 0))) return null;
  const returns = points.slice(1).map((p, k) => Math.log(p.value / points[k]!.value));
  const daily = sd(returns.slice(-window));
  return { window, daily, annual: daily * Math.sqrt(TRADING_DAYS), history_annual: sd(returns) * Math.sqrt(TRADING_DAYS) };
}

/** Kỳ gần nhất không muộn hơn `days` ngày trước kỳ cuối; null nếu kỳ tìm được lệch quá `maxGapDays` (thiếu dữ liệu). */
export function pointDaysAgo(points: SeriesPoint[], days: number, maxGapDays: number): SeriesPoint | null {
  const target = Date.parse(points.at(-1)!.period) - days * 86_400_000;
  const found = points.findLast((p) => Date.parse(p.period) <= target);
  return found && target - Date.parse(found.period) <= maxGapDays * 86_400_000 ? found : null;
}
