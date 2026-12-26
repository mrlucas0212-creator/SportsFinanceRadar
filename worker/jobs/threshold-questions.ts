import type { Json } from "../../packages/engine/core/result.ts";
import { thresholdProbabilities } from "../../packages/engine/finance/threshold.ts";

export type Observed = { period: string; value: number };
export type OpenThreshold = { id: number; closes_on: string; thresholds: number[] };
export type ThresholdRow = { threshold: number; p: number; baseline?: number };
export type NewThreshold = {
  slug_vi: string; slug_en: string; title_vi: string; title_en: string; rule_vi: string; rule_en: string;
  indicator_id: number; closes_at: string; model_version_id: number; period: string; rows: ThresholdRow[];
};

/** Những gì việc này cần ở cơ sở dữ liệu. Luật mở, ghi và đóng nằm trong các hàm của migration 0050. */
export type ThresholdStore = {
  primaryModel(engine: string): Promise<{ id: number; params: Json } | null>;
  indicatorId(source: string, key: string): Promise<number | null>;
  /** Cũ trước, mới nhất ở cuối. */
  observed(indicatorId: number): Promise<Observed[]>;
  openThresholds(indicatorId: number): Promise<OpenThreshold[]>;
  resolveThreshold(questionId: number): Promise<boolean>;
  recordThreshold(questionId: number, versionId: number, period: string, rows: ThresholdRow[]): Promise<number>;
  openThreshold(question: NewThreshold): Promise<number | null>;
};

/** Chuỗi được hỏi. Mốc tròn để người đọc nhớ được; ba mốc mỗi bên của mức lúc mở. */
export const EUR_USD = { source: "ecb", key: "D.USD.EUR.SP00.A", slug: "eur-usd", step: 0.01, side: 3 } as const;
/** Còn ít hơn chừng này ngày công bố tới cuối tháng thì hỏi về cuối tháng sau. */
const MIN_DAYS = 15;
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Chủ nhật Phục sinh (lịch Gregory), để biết thứ Sáu và thứ Hai kề bên. */
function easter(year: number): number {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** ECB công bố tỉ giá tham chiếu mỗi ngày làm việc, trừ các ngày nghỉ của hệ thống thanh toán TARGET. */
export function isEcbDay(ms: number): boolean {
  const d = new Date(ms), week = d.getUTCDay();
  if (week === 0 || week === 6) return false;
  if (["01-01", "05-01", "12-25", "12-26"].includes(iso(ms).slice(5))) return false;
  const e = easter(d.getUTCFullYear());
  return ms !== e - 2 * DAY && ms !== e + DAY;
}

/** Số ngày công bố trong khoảng (from, to]. */
export function ecbDaysBetween(from: string, to: string): number {
  let n = 0;
  for (let t = Date.parse(from) + DAY; t <= Date.parse(to); t += DAY) if (isEcbDay(t)) n++;
  return n;
}

/** Ngày chốt của câu hỏi mở sau kỳ `latest`: ngày công bố cuối tháng gần nhất còn cách đủ xa. */
export function closingDay(latest: string): string {
  const d = new Date(latest);
  for (let k = 1; ; k++) {
    let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 0);
    while (!isEcbDay(t)) t -= DAY;
    if (ecbDaysBetween(latest, iso(t)) >= MIN_DAYS) return iso(t);
  }
}

/** Mốc tròn quanh giá trị hiện tại. Tính bằng số nguyên để 1,07 không thành 1,0700000000000001. */
export function marksAround(value: number, step: number, side: number): number[] {
  const digits = Math.max(0, Math.round(-Math.log10(step)));
  const centre = Math.round(value / step);
  return Array.from({ length: 2 * side + 1 }, (_, i) => Number(((centre - side + i) * step).toFixed(digits)));
}

/** Mốc so sánh khi chấm: người không tính gì, chỉ nói tần suất các lần đổi đã thấy trong cùng số ngày. */
export function pastFrequency(values: number[], horizon: number, thresholds: number[]): number[] {
  const last = values.at(-1)!;
  const ratios = values.slice(0, -horizon).map((v, i) => values[i + horizon]! / v);
  return thresholds.map((x) => (ratios.filter((r) => last * r > x).length + 1) / (ratios.length + 2));
}

const p6 = (x: number) => Number(x.toFixed(6));
/** Mẫu hữu hạn không bao giờ chứng minh được 0% hay 100%. */
const bounded = (p: number) => p6(Math.min(0.999, Math.max(0.001, p)));

function settings(params: Json): { window: number; iterations: number } {
  const p = params as { window?: unknown; iterations?: unknown } | null;
  if (typeof p?.window !== "number" || typeof p.iterations !== "number") throw new Error("Phiên bản engine ngưỡng thiếu cấu hình");
  return { window: p.window, iterations: p.iterations };
}

/** Đóng câu đã tới hạn, ghi xác suất theo số mới nhất cho câu đang mở, và mở câu kế tiếp khi không còn câu nào mở. */
export async function runThresholds(deps: { store: ThresholdStore; now?: () => number; log?: (line: string) => void }): Promise<void> {
  const { store, now = Date.now, log = console.log } = deps;
  const model = await store.primaryModel("threshold");
  if (!model) return log("Câu hỏi ngưỡng: chưa đăng ký phiên bản engine, bỏ qua");
  const { window, iterations } = settings(model.params);
  const indicator = await store.indicatorId(EUR_USD.source, EUR_USD.key);
  if (indicator === null) return log("Câu hỏi ngưỡng: chưa có chỉ số EUR/USD, bỏ qua");
  const series = await store.observed(indicator);
  const latest = series.at(-1);
  if (!latest || series.length <= window) return log(`Câu hỏi ngưỡng: mới có ${series.length} kỳ, chưa đủ`);
  const values = series.map((o) => o.value);
  const chances = (day: string, thresholds: number[]) => {
    const horizon = ecbDaysBetween(latest.period, day);
    return { horizon, list: thresholdProbabilities({ values, horizon, thresholds, window, iterations, seed: Date.parse(latest.period) / DAY }).map((r) => bounded(r.p_above)) };
  };

  let open = 0;
  for (const q of await store.openThresholds(indicator)) {
    if (await store.resolveThreshold(q.id)) {
      log(`Câu hỏi ngưỡng ${q.id}: đã đóng và chấm`);
      continue;
    }
    open++;
    // Từ 0 giờ UTC của ngày chốt trở đi chỉ còn chờ số của nguồn.
    if (now() >= Date.parse(q.closes_on) || latest.period >= q.closes_on) continue;
    const { list } = chances(q.closes_on, q.thresholds);
    const n = await store.recordThreshold(q.id, model.id, latest.period, q.thresholds.map((threshold, i) => ({ threshold, p: list[i]! })));
    log(`Câu hỏi ngưỡng ${q.id}: ghi ${n} xác suất theo kỳ ${latest.period}`);
  }
  if (open > 0) return;

  const day = closingDay(latest.period);
  // Nguồn đứng quá lâu thì không mở câu mới trên số cũ.
  if (now() - Date.parse(latest.period) > 7 * DAY) return log(`Câu hỏi ngưỡng: số mới nhất là ${latest.period}, chưa mở câu mới`);
  const thresholds = marksAround(latest.value, EUR_USD.step, EUR_USD.side);
  const { horizon, list } = chances(day, thresholds);
  const base = pastFrequency(values, horizon, thresholds);
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const two = (n: number) => String(n).padStart(2, "0");
  const vi = `${two(d)}/${two(m)}/${y}`;
  const en = new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const id = await store.openThreshold({
    slug_vi: `${EUR_USD.slug}-${day}`, slug_en: `${EUR_USD.slug}-${day}`,
    title_vi: `EUR/USD ngày ${vi} sẽ ở mức nào?`, title_en: `Where will EUR/USD be on ${en}?`,
    rule_vi: `Tính theo tỉ giá tham chiếu Ngân hàng Trung ương châu Âu (ECB) công bố cho ngày ${vi}. Nếu ngày đó ECB không công bố thì lấy ngày công bố gần nhất trước đó. Một mốc chỉ được tính là đạt khi tỉ giá cao hơn hẳn; bằng đúng mốc là không đạt.`,
    rule_en: `Settled on the European Central Bank (ECB) reference rate published for ${en}. If the ECB publishes nothing that day, the last rate published before it is used. A level counts as passed only when the rate is strictly above it; exactly equal does not count.`,
    indicator_id: indicator, closes_at: `${day}T00:00:00Z`, model_version_id: model.id, period: latest.period,
    rows: thresholds.map((threshold, i) => ({ threshold, p: list[i]!, baseline: p6(base[i]!) })),
  });
  log(id === null ? `Câu hỏi ngưỡng cho ${day} đã có` : `Mở câu hỏi ngưỡng ${id}, chốt ngày ${day}`);
}
