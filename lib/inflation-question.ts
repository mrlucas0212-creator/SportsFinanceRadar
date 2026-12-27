import type { Locale } from "./i18n.ts";
import { formatValue } from "./indicator-view.ts";
import { percent } from "./question-view.ts";

/** Câu hỏi "lạm phát kỳ tới tăng, giữ hay giảm": phần hiển thị, không đọc cơ sở dữ liệu. */
export const INFLATION_INDICATOR = { slug_vi: "lam-phat-my", slug_en: "us-inflation" } as const;
export const INFLATION_ANCHOR = "lam-phat-ky-toi";
/** Xác suất con số công bố từ `level` trở lên, cạnh mốc so. */
export type Level = { level: number; p: number; base: number };
export type Way = { way: "up" | "same" | "down"; p: number; base: number };
export type LevelRow = { threshold: number; probability: number; as_of: string; cause: { baseline: number; latest: number } };
type Common = { id: number; title: Record<Locale, string>; month: string };
export type OpenInflation = Common & { rule: Record<Locale, string>; closes_at: string; locked_at: string; /** Con số mới nhất lúc khoá, %. */ latest: number; levels: Level[]; ways: Way[] };
export type ClosedInflation = Common & { value: number; brier: number; base: number };

/** Xếp mốc từ thấp lên cao và gộp thành tăng, giữ, giảm so với con số mới nhất. Thiếu mốc để tách ba khả năng thì trả null. */
export function levelsOf(rows: LevelRow[]): Pick<OpenInflation, "levels" | "ways" | "latest" | "locked_at"> | null {
  const first = rows[0];
  if (!first) return null;
  const latest = first.cause.latest;
  const levels = rows.map((r) => ({ level: r.threshold, p: r.probability, base: r.cause.baseline })).sort((a, b) => a.level - b.level);
  const near = (x: number) => levels.find((l) => Math.abs(l.level - x) < 0.01);
  const [here, above] = [near(latest), near(latest + 0.1)];
  if (!here || !above) return null;
  const split = (k: "p" | "base") => ({ up: above[k], same: here[k] - above[k], down: 1 - here[k] });
  const [own, base] = [split("p"), split("base")];
  return { latest, levels, locked_at: first.as_of, ways: (["up", "same", "down"] as const).map((way) => ({ way, p: own[way], base: base[way] })) };
}

const by = (w: Way[]) => [...w].sort((a, b) => b.p - a.p) as [Way, Way, Way];
const rate = (v: number, locale: Locale) => `${formatValue(v, 1, locale)}%`;

export const INFLATION_QUESTION_TEXT = {
  vi: {
    way: (w: Way["way"], latest: number) => ({ up: `Tăng, trên ${rate(latest, "vi")}`, same: `Giữ ở ${rate(latest, "vi")}`, down: `Giảm, dưới ${rate(latest, "vi")}` })[w],
    lead(w: Way[]) {
      const [a, b, z] = by(w), name = { up: "tăng", same: "giữ nguyên", down: "giảm" } as const;
      return `Khả năng cao nhất theo Radar AI: lạm phát ${name[a.way]}, ${percent(a.p)}. Khả năng ${name[b.way]} là ${percent(b.p)}, ${name[z.way]} là ${percent(z.p)}.`;
    },
    now: (latest: number) => `Con số mới nhất lúc khoá là ${rate(latest, "vi")}.`,
    what: "Khả năng", own: "Radar AI", base: "Tần suất quá khứ", level: "Con số công bố", atLeast: (v: number) => `Từ ${rate(v, "vi")} trở lên`, levels: "Khả năng đạt từng mức",
    baseNote: "Cột bên phải là tần suất lạm phát từng tăng, giữ hay giảm chừng đó sau một tháng, từ năm 2006. Đó là mốc để so: Radar AI chỉ có giá trị khi về lâu dài đúng hơn cột này.",
    limits: "Radar AI ở đây dựa vào nhịp giá theo mùa và đà tăng giá gần đây. Nó không biết giá xăng, tiền thuê nhà của chính tháng này hay dự báo của giới phân tích.",
    advice: "Không phải khuyến nghị đầu tư.", locked: "Khoá lúc", release: "Số chính thức ra lúc", once: "Con số khoá một lần, không cập nhật, và chính nó đem chấm sau khi có số.",
    rule: "Câu hỏi được chốt thế nào", past: "Các tháng đã chấm", none: "Câu đầu tiên sẽ được chấm khi có số chính thức.",
    result: (v: number) => `Kết quả: ${rate(v, "vi")}`, score: (own: string, base: string) => `Điểm ${own}, mốc so ${base}`,
    scoreNote: "Điểm Brier trung bình qua các mức, từ 0 tới 1, càng thấp càng tốt. Mỗi năm chỉ có mười hai câu, nên vài câu chưa nói được ai hơn ai.",
    short: "Dựa vào nhịp giá theo mùa và đà gần đây.", open: "Xem từng mức và cách chốt", ledger: "Tự kiểm trong sổ cái công khai",
  },
  en: {
    way: (w: Way["way"], latest: number) => ({ up: `Rise above ${rate(latest, "en")}`, same: `Hold at ${rate(latest, "en")}`, down: `Fall below ${rate(latest, "en")}` })[w],
    lead(w: Way[]) {
      const [a, b, z] = by(w), name = { up: "a rise", same: "no change", down: "a fall" } as const;
      return `Radar AI's most likely outcome is ${name[a.way]}, at ${percent(a.p)}. It puts ${name[b.way]} at ${percent(b.p)} and ${name[z.way]} at ${percent(z.p)}.`;
    },
    now: (latest: number) => `The latest figure when this was locked was ${rate(latest, "en")}.`,
    what: "Outcome", own: "Radar AI", base: "Past frequency", level: "Published figure", atLeast: (v: number) => `${rate(v, "en")} or higher`, levels: "Chance of reaching each level",
    baseNote: "The right-hand column is how often inflation has risen, held or fallen by that much in a month since 2006. It is the yardstick: Radar AI is only worth something if it beats that column over time.",
    limits: "Here Radar AI uses seasonal price patterns and the recent pace of price rises. It knows nothing of this month's fuel prices or rents, or of analysts' forecasts.",
    advice: "Not investment advice.", locked: "Locked", release: "Official figure due", once: "The numbers are locked once, never updated, and scored when the figure is out.",
    rule: "How this question is settled", past: "Months already scored", none: "The first score comes when the official figure is out.",
    result: (v: number) => `Result: ${rate(v, "en")}`, score: (own: string, base: string) => `Score ${own}, baseline ${base}`,
    scoreNote: "Brier score averaged across the levels, from 0 to 1; lower is better. There are only twelve questions a year, so a handful cannot settle who is better.",
    short: "Based on seasonal price patterns and the recent pace.", open: "See every level and how it settles", ledger: "Check it in the public ledger",
  },
} as const;
