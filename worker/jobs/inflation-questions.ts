import type { Json } from "../../packages/engine/core/result.ts";
import { chanceAtLeast, inflationOutlook, type InflationParams } from "../../packages/engine/finance/inflation.ts";
import { RELEASES, releaseInstant } from "../../lib/release-calendar.ts";
import { marksAround, type Observed, type ThresholdStore } from "./threshold-questions.ts";

export type NewInflationQuestion = {
  slug_vi: string; slug_en: string; title_vi: string; title_en: string; rule_vi: string; rule_en: string;
  target_period: string; closes_at: string; model_version_id: number; rows: { threshold: number; p: number; baseline: number }[];
};
/** Những gì việc này cần ở cơ sở dữ liệu. Luật mở, chốt và chấm nằm trong các hàm của migration 0058. */
export type InflationStore = Pick<ThresholdStore, "primaryModel" | "indicatorId" | "observed"> & {
  /** Đóng các câu đã có số; trả số câu vừa đóng. */
  settle(): Promise<number>;
  /** Tháng (ngày đầu tháng) của câu đang mở. */
  openTarget(): Promise<string | null>;
  open(question: NewInflationQuestion): Promise<number | null>;
};

export const CPI = { source: "bls", key: "CUUR0000SA0" } as const;
const SIDE = 3;
const next = (month: string) => { const n = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)); return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; };
const ago = (month: string) => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;

function settings(params: Json): InflationParams {
  const p = params as Partial<Record<keyof InflationParams, unknown>> | null;
  const n = (k: keyof InflationParams) => { const v = p?.[k]; if (typeof v !== "number") throw new Error("Phiên bản engine lạm phát thiếu cấu hình"); return v; };
  return { years: n("years"), recent: n("recent"), carry: n("carry"), spread: n("spread") };
}

/** Mốc so khi chấm: người chỉ nhìn con số hiện tại và cộng các mức đổi từng tháng đã thấy. Tháng nguồn bỏ qua thì không tính. */
export function pastMoves(series: { month: string; index: number }[]): number[] {
  const at = new Map(series.map((p) => [p.month, p.index]));
  const yoy = (m: string) => { const [a, b] = [at.get(m), at.get(ago(m))]; return a === undefined || b === undefined ? null : 100 * (a / b - 1); };
  return series.flatMap((p) => { const [a, b] = [yoy(p.month), yoy(next(p.month))]; return a === null || b === null ? [] : [b - a]; });
}

const bounded = (p: number) => Number(Math.min(0.999, Math.max(0.001, p)).toFixed(6));

/** Chốt câu đã có số rồi mở câu cho tháng kế tiếp. Mỗi câu chỉ khoá một lần, trước giờ công bố. */
export async function runInflation(deps: { store: InflationStore; now?: () => number; log?: (line: string) => void }): Promise<void> {
  const { store, now = Date.now, log = console.log } = deps;
  const closed = await store.settle();
  if (closed > 0) log(`Câu hỏi lạm phát: đóng ${closed} câu`);
  const waiting = await store.openTarget();
  if (waiting) return log(`Câu hỏi lạm phát ${waiting.slice(0, 7)}: đã khoá, chờ kết quả`);
  const model = await store.primaryModel("inflation");
  if (!model) return log("Câu hỏi lạm phát: chưa đăng ký phiên bản engine, bỏ qua");
  const indicator = await store.indicatorId(CPI.source, CPI.key);
  if (indicator === null) return log("Câu hỏi lạm phát: chưa có chỉ số giá, bỏ qua");
  const series = (await store.observed(indicator)).map((o: Observed) => ({ month: o.period.slice(0, 7), index: o.value }));
  const params = settings(model.params);
  // Engine chạy được với ít số hơn, nhưng cách đã kiểm lại dùng đủ chừng này tháng: thiếu lịch sử thì chờ.
  const need = params.years * 12 + params.spread;
  if (series.length < need) return log(`::warning::Câu hỏi lạm phát: mới có ${series.length} tháng, cần ${need}`);
  const outlook = inflationOutlook(series, params);
  if (!outlook) return log("::warning::Câu hỏi lạm phát: thiếu tháng cần cho phép so, không mở câu này");
  const month = outlook.month;
  const release = RELEASES.find((r) => r.indicator === "us-inflation" && r.reference === month);
  if (!release) return log(`::warning::Câu hỏi lạm phát ${month}: chưa có ngày công bố trong lib/release-calendar.ts`);
  const closes = releaseInstant(release);
  if (now() >= Date.parse(closes)) return log(`Câu hỏi lạm phát ${month}: đã qua giờ công bố, không mở nữa`);

  const thresholds = marksAround(outlook.latest, 0.1, SIDE);
  const naive = { draws: pastMoves(series).map((d) => outlook.latest + d) };
  const [y, m] = month.split("-") as [string, string];
  const vi = `tháng ${Number(m)}/${y}`;
  const en = new Date(`${month}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const id = await store.open({
    slug_vi: `lam-phat-my-${month}`, slug_en: `us-inflation-${month}`,
    title_vi: `Lạm phát Mỹ ${vi} sẽ tăng, giữ hay giảm?`, title_en: `Will US inflation rise, hold or fall in ${en}?`,
    rule_vi: `Tính theo chỉ số giá tiêu dùng CPI-U, mọi mặt hàng, chưa điều chỉnh mùa vụ của Cục Thống kê Lao động Mỹ (BLS): mức tăng so với cùng tháng năm trước, làm tròn một chữ số. Con số bằng đúng mốc hoặc cao hơn là đạt mốc. Nếu BLS không công bố số ${vi}, câu hỏi bị huỷ và không chấm.`,
    rule_en: `Settled on the U.S. Bureau of Labor Statistics (BLS) CPI-U for all items, not seasonally adjusted: the change from the same month a year earlier, rounded to one decimal. A figure equal to a level or above it counts as reaching that level. If the BLS publishes no figure for ${en}, the question is cancelled and not scored.`,
    target_period: `${month}-01`, closes_at: closes, model_version_id: model.id,
    rows: thresholds.map((threshold) => ({ threshold, p: bounded(chanceAtLeast(outlook, threshold)), baseline: bounded(chanceAtLeast(naive, threshold)) })),
  });
  log(id === null ? `Câu hỏi lạm phát ${month} đã có` : `Mở câu hỏi lạm phát ${id} cho ${month}, chốt lúc ${closes}`);
}
