import type { Fact } from "./fact-suggest.ts";
import type { Locale } from "./i18n.ts";
import type { IndicatorData } from "./indicator-load.ts";
import { formatPeriod, formatValue, MAX_GAP_DAYS, withUnit, type Indicator, type Point } from "./indicator-view.ts";
import { HIT, YIELD_HIT, YIELD_LATER } from "./rate-gap.ts";
import { RELEASES } from "./release-calendar.ts";

/**
 * Bảng dữ kiện của bài tài chính. Người (hay máy) viết bài không gõ số vào bảng mà chỉ ghi mã; máy tự điền nhãn và số từ chuỗi đang có.
 * Mọi mã đều ghim ngày hoặc kỳ, nên bài đọc lại sau một năm vẫn đối chiếu được. Các dạng mã:
 *   eur-usd@2026-12-23                        giá trị đúng kỳ đó
 *   eur-usd@2025-12-23..2026-12-23            thay đổi giữa hai kỳ
 *   eur-usd@low:2025-12-23..2026-12-23        thấp nhất (low) hoặc cao nhất (high) trong khoảng
 *   us-6-month-yield~fed-funds-rate@2026-12-23  số thứ nhất trừ số thứ hai, cùng kỳ
 *   release:us-inflation:2026-12              ngày công bố theo lịch của nguồn
 *   radar:fed-2027-01-27:hold                 xác suất Radar AI đã khoá, đọc từ sổ cái công khai
 *   measure:rate-gap, measure:yield-gap(-later)  kết quả phép đo đã công bố trên trang EUR/USD
 * Hàm thuần.
 */
export type LedgerRow = { question: string; outcome: string; p: number; recorded_at: string; closes_at: string };
export type FinanceSite = { items: readonly Pick<IndicatorData, "indicator" | "points" | "derived">[]; ledger: readonly LedgerRow[]; now: number };
/** `sources`: tên các nguồn phải dẫn khi dùng dòng này. */
export type Built = Fact & { sources: string[]; radar?: true };

const DAY = 86_400_000;
const D = "(\\d{4}-\\d{2}-\\d{2})", S = "([a-z0-9-]+)";
const AT = new RegExp(`^${S}@${D}$`), CHANGE = new RegExp(`^${S}@${D}\\.\\.${D}$`), EDGE = new RegExp(`^${S}@(low|high):${D}\\.\\.${D}$`), LESS = new RegExp(`^${S}~${S}@${D}$`);

const TEXT = {
  vi: {
    change: (n: string, a: string, b: string) => `${n}, thay đổi từ ${a} tới ${b}`, low: (n: string, a: string, b: string) => `${n}, thấp nhất từ ${a} tới ${b}`, high: (n: string, a: string, b: string) => `${n}, cao nhất từ ${a} tới ${b}`,
    less: (a: string, b: string, on: string) => `${a} trừ ${b}, ${on}`, points: "điểm phần trăm", release: (month: string) => `Ngày công bố lạm phát Mỹ ${month}`,
    fed: { cut: "Fed giảm lãi suất", hold: "Fed giữ nguyên lãi suất", hike: "Fed tăng lãi suất" }, onFed: (what: string, on: string) => `Radar AI: ${what}, họp ngày ${on}`,
    cpi: { up: "tăng", same: "không đổi", down: "giảm" }, onCpi: (what: string, month: string) => `Radar AI: lạm phát Mỹ ${month} ${what} so với kỳ trước`,
    above: (level: string, on: string) => `Radar AI: EUR/USD cao hơn ${level} ngày ${on}`, measure: "Số lần tỉ giá EUR/USD đi đúng chiều chênh lệch lãi suất, từng 12 tháng từ năm 2000 tới 2026", yields: "Số lần tỉ giá EUR/USD đi cùng chiều chênh lệch lợi suất 2 năm, từng 12 tháng từ năm 2004 tới 2026", later: "Số lần tỉ giá EUR/USD đi cùng chiều chênh lệch lợi suất 2 năm, riêng nửa sau của giai đoạn đo",
  },
  en: {
    change: (n: string, a: string, b: string) => `${n}, change from ${a} to ${b}`, low: (n: string, a: string, b: string) => `${n}, low from ${a} to ${b}`, high: (n: string, a: string, b: string) => `${n}, high from ${a} to ${b}`,
    less: (a: string, b: string, on: string) => `${a} minus ${b}, ${on}`, points: "percentage points", release: (month: string) => `Release date for US inflation, ${month}`,
    fed: { cut: "Fed cuts rates", hold: "Fed holds rates", hike: "Fed raises rates" }, onFed: (what: string, on: string) => `Radar AI: ${what} at the ${on} meeting`,
    cpi: { up: "rises", same: "is unchanged", down: "falls" }, onCpi: (what: string, month: string) => `Radar AI: US inflation ${what} in ${month}`,
    above: (level: string, on: string) => `Radar AI: EUR/USD above ${level} on ${on}`, measure: "How often EUR/USD moved the way the rate gap pointed, 12-month stretches from 2000 to 2026", yields: "How often EUR/USD moved with the 2-year yield gap, 12-month stretches from 2004 to 2026", later: "How often EUR/USD moved with the 2-year yield gap, later half of the period tested",
  },
} as const;

/** Nhãn ghi tên tháng đầy đủ để bộ kiểm đọc được ngày trong bài tiếng Anh. */
function when(period: string, frequency: Indicator["frequency"], locale: Locale): string {
  if (locale === "vi" || frequency !== "daily") return formatPeriod(period, frequency, locale);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }).format(new Date(period));
}
const signed = (v: number, digits: number, locale: Locale) => { const s = formatValue(Math.abs(v), digits, locale); return Number(v.toFixed(digits)) === 0 ? s : `${v > 0 ? "+" : "−"}${s}`; };
const pct = (p: number, locale: Locale) => (p > 0 && p < 0.01 ? (locale === "vi" ? "dưới 1%" : "under 1%") : `${Math.round(p * 100)}%`);

/** Chuỗi ngày phải còn mới; chuỗi tháng phải là kỳ mới nhất. Bài nói chuyện hiện tại bằng số đã cũ thì không được lên. */
function fresh(points: readonly Point[], used: string, frequency: Indicator["frequency"]): boolean {
  const last = points.at(-1)!.period;
  return frequency === "daily" ? Date.parse(last) - Date.parse(used) <= MAX_GAP_DAYS.daily * DAY : used === last;
}

export function buildFinanceFacts(refs: readonly string[], locale: Locale, site: FinanceSite): { facts: Built[]; problems: string[] } {
  const text = TEXT[locale], problems: string[] = [], facts: Built[] = [], newest = new Map<string, string>();
  const get = (slug: string, ...days: string[]) => {
    const x = site.items.find((i) => i.indicator.slug_en === slug);
    if (!x) throw new Error(`không có chỉ số ${slug}`);
    const values = days.map((d) => { const p = x.points.find((q) => q.period === d); if (!p) throw new Error(`${slug} không có số cho kỳ ${d}`); return p.value; });
    for (const d of days) if (d > (newest.get(slug) ?? "")) newest.set(slug, d);
    const i = x.indicator;
    return { i, points: x.points, values, name: locale === "vi" ? i.name_vi : i.name_en, sources: (x.derived?.sources ?? [i.source]).map((s) => s.name), on: (d: string) => when(d, i.frequency, locale) };
  };
  /** Dòng khoá đầu tiên của một câu; câu đã tới giờ chốt thì bài không còn được nói như chuyện sắp tới. */
  const locked = (question: string, outcome: string) => {
    const row = site.ledger.filter((r) => r.question === question && r.outcome === outcome).sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))[0];
    if (!row) throw new Error(`sổ cái không có ${question}, ${outcome}`);
    if (Date.parse(row.closes_at) <= site.now) throw new Error(`câu ${question} đã chốt`);
    return row.p;
  };
  const one = (ref: string): Built => {
    let m: RegExpMatchArray | null;
    if ((m = ref.match(AT))) { const x = get(m[1]!, m[2]!); return { label: `${x.name}, ${x.on(m[2]!)}`, value: withUnit(x.values[0]!, x.i, locale), sources: x.sources }; }
    if ((m = ref.match(CHANGE))) {
      const x = get(m[1]!, m[2]!, m[3]!), [a, b] = x.values as [number, number];
      if (m[2]! >= m[3]!) throw new Error("kỳ đầu phải trước kỳ sau");
      const value = x.i.unit === "%" ? `${signed(b - a, x.i.decimals, locale)} ${text.points}` : `${signed((b / a - 1) * 100, 1, locale)}%`;
      return { label: text.change(x.name, x.on(m[2]!), x.on(m[3]!)), value, sources: x.sources };
    }
    if ((m = ref.match(EDGE))) {
      const x = get(m[1]!, m[3]!, m[4]!), side = m[2] as "low" | "high", inside = x.points.filter((p) => p.period >= m![3]! && p.period <= m![4]!);
      const best = inside.reduce((p, q) => ((side === "low" ? q.value < p.value : q.value > p.value) ? q : p));
      return { label: text[side](x.name, x.on(m[3]!), x.on(m[4]!)), value: `${withUnit(best.value, x.i, locale)} (${x.on(best.period)})`, sources: x.sources };
    }
    if ((m = ref.match(LESS))) {
      const a = get(m[1]!, m[3]!), b = get(m[2]!, m[3]!);
      if (a.i.unit !== b.i.unit || a.i.unit !== "%") throw new Error("chỉ trừ được hai chỉ số cùng tính bằng %");
      return { label: text.less(a.name, b.name, a.on(m[3]!)), value: `${signed(a.values[0]! - b.values[0]!, Math.max(a.i.decimals, b.i.decimals), locale)} ${text.points}`, sources: [...a.sources, ...b.sources] };
    }
    if ((m = ref.match(/^release:([a-z-]+):(\d{4}-\d{2})$/))) {
      const r = RELEASES.find((x) => x.indicator === m![1] && x.reference === m![2]);
      if (!r) throw new Error("lịch công bố không có kỳ này");
      if (Date.parse(r.date) + DAY <= site.now) throw new Error("kỳ này đã công bố");
      return { label: text.release(formatPeriod(`${r.reference}-01`, "monthly", locale)), value: when(r.date, "daily", locale), sources: ["U.S. Bureau of Labor Statistics"] };
    }
    if ((m = ref.match(/^radar:fed-(\d{4}-\d{2}-\d{2}):(cut|hold|hike)$/))) return { label: text.onFed(text.fed[m[2] as "cut"], when(m[1]!, "daily", locale)), value: pct(locked(`fed-${m[1]}`, m[2]!), locale), sources: [], radar: true };
    if ((m = ref.match(/^radar:eur-usd-(\d{4}-\d{2}-\d{2}):(\d\.\d+)$/))) return { label: text.above(formatValue(Number(m[2]), 2, locale), when(m[1]!, "daily", locale)), value: pct(locked(`eur-usd-${m[1]}`, String(Number(m[2]))), locale), sources: [], radar: true };
    if ((m = ref.match(/^radar:us-inflation-(\d{4}-\d{2}):(up|same|down)$/))) {
      const q = `us-inflation-${m[1]}`, latest = get("us-inflation").points.at(-1)!, base = Number(latest.value.toFixed(1));
      const here = locked(q, String(base)), above = locked(q, String(Number((base + 0.1).toFixed(1)))), p = { up: above, same: here - above, down: 1 - here };
      return { label: text.onCpi(text.cpi[m[2] as "up"], formatPeriod(`${m[1]}-01`, "monthly", locale)), value: pct(p[m[2] as "up"], locale), sources: [], radar: true };
    }
    if (ref === "measure:rate-gap") return { label: text.measure, value: `${HIT}%`, sources: ["Federal Reserve Bank of New York", "European Central Bank"] };
    if (ref === "measure:yield-gap" || ref === "measure:yield-gap-later") {
      const later = ref.endsWith("-later");
      return { label: later ? text.later : text.yields, value: `${later ? YIELD_LATER : YIELD_HIT}%`, sources: ["U.S. Department of the Treasury", "European Central Bank"] };
    }
    throw new Error("mã không đúng dạng nào");
  };
  for (const ref of refs) try { facts.push(one(ref)); } catch (e) { problems.push(`Dữ kiện "${ref}": ${(e as Error).message}`); }
  for (const [slug, day] of newest) {
    const x = site.items.find((i) => i.indicator.slug_en === slug)!;
    if (!fresh(x.points, day, x.indicator.frequency)) problems.push(`${slug}: bài dùng số tới ${day} trong khi trang đã có số ${x.points.at(-1)!.period}`);
  }
  return { facts, problems };
}

/** Ba tệp câu hỏi trong sổ cái công khai → các dòng đã khoá. Tệp Fed ghi `outcome`, hai tệp kia ghi `level`. */
export function readLedger(csv: string): LedgerRow[] {
  const [head, ...lines] = csv.trim().split("\n").map((l) => l.trim().split(","));
  const at = (...names: string[]) => { const i = head!.findIndex((h) => names.includes(h)); if (i < 0) throw new Error(`sổ cái thiếu cột ${names.join(" hoặc ")}`); return i; };
  const [q, o, p, r, c] = [at("question"), at("outcome", "level"), at("p", "p_above", "p_at_least"), at("recorded_at"), at("closes_at")];
  return lines.map((l) => ({ question: l[q]!, outcome: /^[\d.]+$/.test(l[o]!) ? String(Number(l[o])) : l[o]!, p: Number(l[p]), recorded_at: l[r]!, closes_at: l[c]! }));
}
