import type { Locale } from "./i18n.ts";
import { formatPeriod, formatValue } from "./indicator-view.ts";
import { percent } from "./question-view.ts";

/** Câu hỏi "Fed giảm, giữ hay tăng lãi suất ở cuộc họp tới": ba khả năng, khoá một lần, chấm cạnh mốc tần suất. */
export type Move = -1 | 0 | 1;
export type Chance = { move: Move; p: number; base: number };
export type OpenFed = { id: number; title: Record<Locale, string>; rule: Record<Locale, string>; meets_on: string; locked_at: string; upper: number; /** Lợi suất 6 tháng mà con số đã tính tới; null khi câu khoá bằng bản chưa biết lợi suất. */ bill_yield: number | null; chances: Chance[] };
export type ClosedFed = { id: number; title: Record<Locale, string>; meets_on: string; move: Move; upper: number; brier: number; base: number };
export type ChanceRow = { move: Move; probability: number; as_of: string; cause: { baseline: number; upper: number; bill_yield?: number } };

/** Trang có câu hỏi: trang lãi suất Fed. */
export const FED_INDICATOR = { slug_vi: "lai-suat-fed", slug_en: "fed-funds-rate" } as const;
/** Lợi suất trái phiếu 6 tháng: thước đo kỳ vọng thị trường đặt cạnh câu hỏi. */
export const BILL_INDICATOR = { slug_vi: "loi-suat-my-6-thang", slug_en: "us-6-month-yield" } as const;
export const FED_ANCHOR = "cuoc-hop-fed";

/** Ba dòng của lần khoá, xếp giảm, giữ, tăng; thiếu dòng nào thì coi như chưa có gì để hiện. */
export function chancesOf(rows: ChanceRow[]): Pick<OpenFed, "chances" | "locked_at" | "upper" | "bill_yield"> | null {
  const first = [...rows].sort((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of))[0];
  if (!first) return null;
  const chances = ([-1, 0, 1] as const).flatMap((move) => rows.filter((r) => r.move === move && r.as_of === first.as_of).map((r) => ({ move, p: r.probability, base: r.cause.baseline })));
  return chances.length === 3 ? { chances, locked_at: first.as_of, upper: first.cause.upper, bill_yield: first.cause.bill_yield ?? null } : null;
}

const day = (on: string, locale: Locale) => formatPeriod(on, "daily", locale);
const rate = (x: number, locale: Locale) => `${formatValue(x, 2, locale)}%`;
const by = (c: Chance[]) => [...c].sort((a, b) => b.p - a.p) as [Chance, Chance, Chance];

/** Chữ trên trang chỉ nói con số nghĩa là gì, yếu ở đâu, chấm ra sao; không nói cách tính. */
export const FED_TEXT = {
  vi: {
    move: { "-1": "Giảm", "0": "Giữ nguyên", "1": "Tăng" },
    lead(c: Chance[]) {
      const [a, b, z] = by(c);
      const name = { "-1": "giảm", "0": "giữ nguyên", "1": "tăng" } as const;
      return `Khả năng cao nhất theo Radar AI: Fed ${name[`${a.move}`]} lãi suất, ${percent(a.p)}. Khả năng ${name[`${b.move}`]} là ${percent(b.p)}, ${name[`${z.move}`]} là ${percent(z.p)}.`;
    },
    what: "Khả năng", own: "Radar AI", base: "Tần suất quá khứ",
    now: (upper: number) => `Cận trên của khung lãi suất mục tiêu đang là ${rate(upper, "vi")}.`,
    baseNote: "Cột bên phải là tần suất Fed đã giảm, giữ hay tăng ở các cuộc họp từ năm 1994. Đó là mốc để so: Radar AI chỉ có giá trị khi về lâu dài đúng hơn cột này.",
    limits: "Radar AI ở đây chỉ dựa vào các quyết định trước đây của Fed. Nó không biết số lạm phát, việc làm, phát biểu của Fed hay kỳ vọng của thị trường, nên đi theo đà và thường không thấy trước lúc Fed đổi hướng.",
    limitsYield: (y: number) => `Radar AI ở đây dựa vào các quyết định trước đây của Fed và lợi suất trái phiếu Kho bạc 6 tháng ngay sau cuộc họp trước (${rate(y, "vi")}). Nó không đọc phát biểu của Fed, và không biết những gì xảy ra sau lúc khoá.`,
    market(y: number, on: string, upper: number, used: boolean) {
      const gap = Number((y - upper).toFixed(2)), size = `${formatValue(Math.abs(gap), 2, "vi")} điểm phần trăm`;
      const where = Math.abs(gap) < 0.05 ? "gần bằng cận trên: thị trường gần như không chờ thay đổi" : gap > 0 ? `cao hơn cận trên ${size}: dấu hiệu thị trường chờ lãi suất tăng` : `thấp hơn cận trên ${size}: dấu hiệu thị trường chờ lãi suất giảm`;
      return `Lợi suất trái phiếu Mỹ 6 tháng ngày ${day(on, "vi")} là ${rate(y, "vi")}, ${where}.${used ? "" : " Con số Radar AI ở trên chưa tính tới điều này."}`;
    },
    marketTitle: "Thị trường trái phiếu đang nói gì", marketLink: "Xem lợi suất 6 tháng",
    shortYield: "Dựa vào các quyết định trước đây của Fed và lợi suất trái phiếu ngắn hạn.",
    advice: "Không phải khuyến nghị đầu tư.", locked: "Khoá lúc", once: "Con số khoá một lần, không cập nhật, và chính nó đem chấm sau cuộc họp.",
    rule: "Câu hỏi được chốt thế nào", past: "Các cuộc họp đã chấm", none: (on: string) => `Câu đầu tiên sẽ được chấm vài ngày sau cuộc họp ngày ${day(on, "vi")}.`,
    result: (m: Move, upper: number) => `Kết quả: ${{ "-1": "giảm", "0": "giữ nguyên", "1": "tăng" }[`${m}`]} (cận trên ${rate(upper, "vi")})`, score: (own: string, base: string) => `Điểm ${own}, mốc so ${base}`,
    scoreNote: "Điểm Brier từ 0 tới 2, càng thấp càng tốt. Mỗi năm chỉ có bảy, tám cuộc họp, nên vài câu chưa nói được ai hơn ai.", short: "Chỉ dựa vào các quyết định trước đây của Fed.", open: "Xem giới hạn và cách chốt", ledger: "Tự kiểm trong sổ cái công khai",
  },
  en: {
    move: { "-1": "Cut", "0": "Hold", "1": "Raise" },
    lead(c: Chance[]) {
      const [a, b, z] = by(c);
      const name = { "-1": "a cut", "0": "no change", "1": "a rise" } as const;
      return `Radar AI's most likely outcome is ${name[`${a.move}`]}, at ${percent(a.p)}. It puts ${name[`${b.move}`]} at ${percent(b.p)} and ${name[`${z.move}`]} at ${percent(z.p)}.`;
    },
    what: "Outcome", own: "Radar AI", base: "Past frequency",
    now: (upper: number) => `The upper limit of the target range is currently ${rate(upper, "en")}.`,
    baseNote: "The right-hand column is how often the Fed has cut, held or raised at its meetings since 1994. It is the yardstick: Radar AI is only worth something if it beats that column over time.",
    limits: "Here Radar AI looks only at the Fed's own past decisions. It knows nothing about inflation, jobs, Fed speeches or market expectations, so it follows momentum and will usually miss a change of direction.",
    limitsYield: (y: number) => `Here Radar AI uses the Fed's past decisions and the 6-month Treasury yield right after the previous meeting (${rate(y, "en")}). It does not read Fed speeches and knows nothing of what happened after it was locked.`,
    market(y: number, on: string, upper: number, used: boolean) {
      const gap = Number((y - upper).toFixed(2)), size = `${formatValue(Math.abs(gap), 2, "en")} percentage points`;
      const where = Math.abs(gap) < 0.05 ? "close to the upper limit: markets see little change ahead" : gap > 0 ? `${size} above the upper limit: a sign that markets expect higher rates` : `${size} below the upper limit: a sign that markets expect lower rates`;
      return `The 6-month Treasury yield on ${day(on, "en")} was ${rate(y, "en")}, ${where}.${used ? "" : " The Radar AI numbers above do not take this into account."}`;
    },
    marketTitle: "What the bond market is saying", marketLink: "See the 6-month yield",
    shortYield: "Based on the Fed's past decisions and short-term Treasury yields.",
    advice: "Not investment advice.", locked: "Locked", once: "The numbers are locked once, never updated, and scored after the meeting.",
    rule: "How this question is settled", past: "Meetings already scored", none: (on: string) => `The first score comes a few days after the ${day(on, "en")} meeting.`,
    result: (m: Move, upper: number) => `Result: ${{ "-1": "cut", "0": "held", "1": "raised" }[`${m}`]} (upper limit ${rate(upper, "en")})`, score: (own: string, base: string) => `Score ${own}, baseline ${base}`,
    scoreNote: "Brier score from 0 to 2; lower is better. There are only seven or eight meetings a year, so a handful of questions cannot settle who is better.", short: "Based only on the Fed's own past decisions.", open: "See the limits and how it settles", ledger: "Check it in the public ledger",
  },
} as const;
