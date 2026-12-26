import type { Locale } from "./i18n.ts";
import { formatPeriod, formatValue } from "./indicator-view.ts";
import { percent } from "./question-view.ts";

/** Câu hỏi "chỉ số này ngày X ở mức nào": mỗi mốc một xác suất cao hơn mốc đó. */
export type HistoryRow = { threshold: number; probability: number; as_of: string; period: string };
export type Mark = { threshold: number; first: number; now: number };
export type OpenQuestion = { id: number; title: Record<Locale, string>; rule: Record<Locale, string>; closes_on: string; locked_at: string; updated_at: string; period: string; marks: Mark[] };
export type ClosedQuestion = { id: number; title: Record<Locale, string>; closes_on: string; value: number; period: string; brier: number; base: number };

/** Gộp các lần ghi: lần đầu là con số đem chấm, lần cuối là con số hiện tại. Mốc cao đứng trên. */
export function marksOf(rows: HistoryRow[]): Pick<OpenQuestion, "marks" | "locked_at" | "updated_at" | "period"> | null {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of));
  const [first, last] = [sorted[0]!, sorted.at(-1)!];
  const at = (stamp: string) => new Map(sorted.filter((r) => r.as_of === stamp).map((r) => [r.threshold, r.probability]));
  const [before, now] = [at(first.as_of), at(last.as_of)];
  const marks = [...now].flatMap(([threshold, p]) => (before.has(threshold) ? [{ threshold, first: before.get(threshold)!, now: p }] : [])).sort((a, b) => b.threshold - a.threshold);
  return { marks, locked_at: first.as_of, updated_at: last.as_of, period: last.period };
}

/** Khoảng hẹp nhất giữa hai mốc mà Radar AI cho ít nhất `share`; null khi cả dải mốc cũng chưa đủ. */
export function likelyRange(marks: Mark[], share = 0.6): { low: number; high: number; p: number } | null {
  const up = [...marks].sort((a, b) => a.threshold - b.threshold);
  const all = up.flatMap((a, i) => up.slice(i + 1).map((b) => ({ low: a.threshold, high: b.threshold, p: a.now - b.now }))).filter((r) => r.p >= share);
  return all.sort((a, b) => Math.round((a.high - a.low - (b.high - b.low)) * 1e6) || b.p - a.p)[0] ?? null;
}

/** Vị trí chèn dòng "hiện tại" trong danh sách mốc xếp từ cao xuống thấp. */
export const placeOf = (marks: Mark[], value: number) => marks.filter((m) => m.threshold >= value).length;

/** Chỉ số có câu hỏi ngưỡng. Thêm chỉ số khác khi engine đã qua kiểm lại cho chỉ số đó. */
export const THRESHOLD_INDICATORS = [{ slug_vi: "ti-gia-eur-usd", slug_en: "eur-usd" }] as const;
export const THRESHOLD_ANCHOR = "radar-ai";
const level = (x: number, locale: Locale) => formatValue(x, 2, locale);
const points = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;
const day = (period: string, locale: Locale) => formatPeriod(period, "daily", locale);

/** Chữ trên trang chỉ nói con số nghĩa là gì, yếu ở đâu, chấm ra sao; không nói cách tính. */
export const THRESHOLD_TEXT = {
  vi: {
    fed: (on: string) => `Fed họp ngày ${day(on, "vi")}, trước ngày chốt. Quyết định lãi suất có thể làm tỉ giá đi xa hơn mức gần đây.`, fedLink: "Radar AI nói gì về cuộc họp này",
    group: "Tài chính", above: (x: number) => `Cao hơn ${level(x, "vi")}`, now: (v: string, on: string) => `Mức gần nhất: ${v} (${day(on, "vi")})`,
    lead: (r: { low: number; high: number; p: number } | null, on: string) => (r ? `Radar AI cho ${percent(r.p)} khả năng tỉ giá ngày ${day(on, "vi")} nằm trong khoảng ${level(r.low, "vi")}–${level(r.high, "vi")}.` : `Radar AI chưa nghiêng rõ về khoảng nào cho ngày ${day(on, "vi")}.`),
    level: "Mốc", chance: "Khả năng", since: (d: number, p: number) => `Lúc khoá là ${percent(p)}, nay đổi ${points(d)} điểm phần trăm`, moved: (d: number) => points(d),
    locked: "Khoá lúc", updated: (on: string) => `Đang dùng tỉ giá ngày ${day(on, "vi")}`,
    small: "Số nhỏ là mức đổi từ lúc khoá, tính bằng điểm phần trăm.",
    scored: "Con số khoá lúc mở câu hỏi mới là con số đem chấm. Các lần cập nhật sau chỉ để theo dõi.",
    meaning: "Con số cho biết tỉ giá có thể đi xa tới đâu, dựa trên mức dao động gần đây. Nó không dự báo tỉ giá sẽ lên hay xuống, và không biết trước những cú sốc như một quyết định lãi suất bất ngờ.",
    advice: "Không phải khuyến nghị đầu tư.", rule: "Câu hỏi được chốt thế nào", past: "Các câu đã chấm",
    none: (on: string) => `Câu đầu tiên sẽ được chấm khi có tỉ giá ngày ${day(on, "vi")}.`,
    result: (v: string, on: string) => `Kết quả: ${v} (${day(on, "vi")})`, score: (own: string, base: string) => `Điểm ${own}, mốc so ${base}`,
    scoreNote: "Điểm Brier trung bình qua các mốc, từ 0 tới 1, càng thấp càng tốt. Mốc so là người chỉ nói lại tần suất đã thấy trong quá khứ.", open: "Xem mọi mốc", ledger: "Tự kiểm trong sổ cái công khai",
  },
  en: {
    fed: (on: string) => `The Fed meets on ${day(on, "en")}, before this question settles. A rate decision could move the rate further than it has moved lately.`, fedLink: "What Radar AI says about that meeting",
    group: "Finance", above: (x: number) => `Above ${level(x, "en")}`, now: (v: string, on: string) => `Latest rate: ${v} (${day(on, "en")})`,
    lead: (r: { low: number; high: number; p: number } | null, on: string) => (r ? `Radar AI gives a ${percent(r.p)} chance that the rate on ${day(on, "en")} falls between ${level(r.low, "en")} and ${level(r.high, "en")}.` : `Radar AI does not clearly favour any range for ${day(on, "en")}.`),
    level: "Level", chance: "Chance", since: (d: number, p: number) => `${percent(p)} when locked, ${points(d)} percentage points since`, moved: (d: number) => points(d),
    locked: "Locked", updated: (on: string) => `Using the rate for ${day(on, "en")}`,
    small: "The small figures show the change since locking, in percentage points.",
    scored: "The numbers locked when the question opened are the ones that get scored. Later updates are only for following along.",
    meaning: "The numbers say how far the rate could travel, based on how much it has moved recently. They do not predict whether it will rise or fall, and they cannot foresee shocks such as a surprise interest-rate decision.",
    advice: "Not investment advice.", rule: "How this question is settled", past: "Questions already scored",
    none: (on: string) => `The first question will be scored once the rate for ${day(on, "en")} is published.`,
    result: (v: string, on: string) => `Result: ${v} (${day(on, "en")})`, score: (own: string, base: string) => `Score ${own}, baseline ${base}`,
    scoreNote: "Average Brier score across the levels, from 0 to 1; lower is better. The baseline simply repeats how often such moves happened in the past.", open: "See every level", ledger: "Check it in the public ledger",
  },
} as const;
