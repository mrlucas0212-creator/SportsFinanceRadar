import type { ArticleEvent } from "./article-audit.ts";
import type { Fact, FactState } from "./fact-suggest.ts";
import type { Locale } from "./i18n.ts";
import type { IndicatorData } from "./indicator-load.ts";
import { formatPeriod, formatValue, MAX_GAP_DAYS, withUnit, type Indicator, type Point } from "./indicator-view.ts";
import { HIT, YIELD_HIT, YIELD_LATER } from "./rate-gap.ts";
import { releaseInstant, RELEASES } from "./release-calendar.ts";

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

/** Chuỗi có chạy qua kỳ này nhưng nguồn không còn số cho đúng kỳ đó: khác với kỳ nằm ngoài phần đã đọc. */
class Gone extends Error {}

/** Mã → dòng dữ kiện. `published`: bài đã đăng, nên câu đã chốt hay kỳ đã công bố vẫn đối chiếu được. */
function reader(locale: Locale, site: FinanceSite, published: boolean) {
  const text = TEXT[locale], newest = new Map<string, string>();
  const get = (slug: string, ...days: string[]) => {
    const x = site.items.find((i) => i.indicator.slug_en === slug);
    if (!x) throw new Error(`không có chỉ số ${slug}`);
    const values = days.map((d) => { const p = x.points.find((q) => q.period === d); if (!p) { const why = `${slug} không có số cho kỳ ${d}`; throw x.points.length > 0 && d > x.points[0]!.period && d < x.points.at(-1)!.period ? new Gone(why) : new Error(why); } return p.value; });
    for (const d of days) if (d > (newest.get(slug) ?? "")) newest.set(slug, d);
    const i = x.indicator;
    return { i, points: x.points, values, name: locale === "vi" ? i.name_vi : i.name_en, sources: (x.derived?.sources ?? [i.source]).map((s) => s.name), on: (d: string) => when(d, i.frequency, locale) };
  };
  /** Dòng khoá đầu tiên của một câu; câu đã tới giờ chốt thì bài không còn được nói như chuyện sắp tới. */
  const locked = (question: string, outcome: string) => {
    const row = site.ledger.filter((r) => r.question === question && r.outcome === outcome).sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))[0];
    if (!row) throw new Error(`sổ cái không có ${question}, ${outcome}`);
    if (!published && Date.parse(row.closes_at) <= site.now) throw new Error(`câu ${question} đã chốt`);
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
      if (!published && Date.parse(r.date) + DAY <= site.now) throw new Error("kỳ này đã công bố");
      return { label: text.release(formatPeriod(`${r.reference}-01`, "monthly", locale)), value: when(r.date, "daily", locale), sources: ["U.S. Bureau of Labor Statistics"] };
    }
    if ((m = ref.match(/^radar:fed-(\d{4}-\d{2}-\d{2}):(cut|hold|hike)$/))) return { label: text.onFed(text.fed[m[2] as "cut"], when(m[1]!, "daily", locale)), value: pct(locked(`fed-${m[1]}`, m[2]!), locale), sources: [], radar: true };
    if ((m = ref.match(/^radar:eur-usd-(\d{4}-\d{2}-\d{2}):(\d\.\d+)$/))) return { label: text.above(formatValue(Number(m[2]), 2, locale), when(m[1]!, "daily", locale)), value: pct(locked(`eur-usd-${m[1]}`, String(Number(m[2]))), locale), sources: [], radar: true };
    if ((m = ref.match(/^radar:us-inflation-(\d{4}-\d{2}):(up|same|down)$/))) {
      // Tăng hay giảm so với kỳ ngay trước tháng được hỏi, nên số ra sau đó không làm đổi mốc.
      const q = `us-inflation-${m[1]}`, latest = get("us-inflation").points.findLast((x) => x.period < `${m![1]}-01`);
      if (!latest) throw new Error("không có số của kỳ trước");
      const base = Number(latest.value.toFixed(1));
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
  return { one, newest };
}

export function buildFinanceFacts(refs: readonly string[], locale: Locale, site: FinanceSite): { facts: Built[]; problems: string[] } {
  const problems: string[] = [], facts: Built[] = [], { one, newest } = reader(locale, site, false);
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

/** Mẫu nhãn → biểu thức đọc ngược; mỗi chỗ trống thành một nhóm. Lấy từ chính `TEXT` nên sửa chữ của nhãn thì phần đọc đổi theo. */
const reverse = (label: string) => new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("\u0001", "(.+)")}$`);
const _ = "\u0001";

/** "23/12/2026", "tháng 11/2026", "December 23, 2026", "November 2026" → ngày đầu kỳ như trong cơ sở dữ liệu. */
function periodOf(text: string, locale: Locale): string | null {
  const iso = (y: string, m: number, d: string) => `${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`;
  if (locale === "vi") {
    const day = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/), month = text.match(/^tháng (\d{1,2})\/(\d{4})$/);
    return day ? iso(day[3]!, Number(day[2]), day[1]!) : month ? iso(month[2]!, Number(month[1]), "1") : null;
  }
  const m = text.match(/^([A-Z][a-z]+) (?:(\d{1,2}), )?(\d{4})$/), at = m ? MONTHS.indexOf(m[1]!) : -1;
  return m && at >= 0 ? iso(m[3]!, at + 1, m[2] ?? "1") : null;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Named = { indicator: Pick<Indicator, "slug_en" | "name_vi" | "name_en"> };
/** Nhãn của một dòng dữ kiện → các mã có thể đã sinh ra nó. Nơi gọi dựng lại nhãn từ mã và chỉ nhận mã cho đúng nhãn đó. */
function refsOf(label: string, locale: Locale, items: readonly Named[]): string[] {
  const text = TEXT[locale], out: string[] = [];
  const slug = (name: string) => items.find((x) => (locale === "vi" ? x.indicator.name_vi : x.indicator.name_en) === name)?.indicator.slug_en;
  const read = (template: string, build: (a: string, b: string, c: string) => string | null | undefined) => { const m = label.match(reverse(template)); const ref = m && build(m[1]!, m[2] ?? "", m[3] ?? ""); if (ref) out.push(ref); };
  const range = (kind: string) => (n: string, a: string, b: string) => { const s = slug(n), [from, to] = [periodOf(a, locale), periodOf(b, locale)]; return s && from && to ? `${s}@${kind}${from}..${to}` : null; };
  // Tên và ngày tiếng Anh đều có thể chứa dấu phẩy: cắt ở từng dấu phẩy.
  for (let i = label.indexOf(", "); i >= 0; i = label.indexOf(", ", i + 1)) { const s = slug(label.slice(0, i)), day = periodOf(label.slice(i + 2), locale); if (s && day) out.push(`${s}@${day}`); }
  read(text.change(_, _, _), range(""));
  for (const side of ["low", "high"] as const) read(text[side](_, _, _), range(`${side}:`));
  const joint = text.less("", "", "").replace(/, $/, "");
  for (let i = label.indexOf(joint); i >= 0; i = label.indexOf(joint, i + 1)) {
    const a = slug(label.slice(0, i)), rest = label.slice(i + joint.length);
    for (let j = rest.indexOf(", "); j >= 0; j = rest.indexOf(", ", j + 1)) { const b = slug(rest.slice(0, j)), day = periodOf(rest.slice(j + 2), locale); if (a && b && day) out.push(`${a}~${b}@${day}`); }
  }
  read(text.release(_), (month) => { const p = periodOf(month, locale); return p && `release:us-inflation:${p.slice(0, 7)}`; });
  for (const [move, what] of Object.entries(text.fed)) read(text.onFed(what, _), (on) => { const p = periodOf(on, locale); return p && `radar:fed-${p}:${move}`; });
  for (const [way, what] of Object.entries(text.cpi)) read(text.onCpi(what, _), (month) => { const p = periodOf(month, locale); return p && `radar:us-inflation-${p.slice(0, 7)}:${way}`; });
  read(text.above(_, _), (level, on) => { const p = periodOf(on, locale); return p && `radar:eur-usd-${p}:${level.replace(",", ".")}`; });
  out.push(...(label === text.measure ? ["measure:rate-gap"] : label === text.yields ? ["measure:yield-gap"] : label === text.later ? ["measure:yield-gap-later"] : []));
  return [...new Set(out)];
}

/** Các câu hỏi và kỳ sớm nhất mà bảng dữ kiện nhắc tới, để chỉ đọc đúng phần cần từ cơ sở dữ liệu. */
export function financeNeeds(facts: readonly Fact[], locale: Locale, items: readonly Named[]): { questions: string[]; since: string | null } {
  const refs = facts.flatMap((f) => refsOf(f.label.trim(), locale, items));
  return { questions: [...new Set(refs.flatMap((r) => r.match(/^radar:([a-z0-9-]+):/)?.[1] ?? []))], since: refs.filter((r) => r.includes("@")).flatMap((r) => r.match(/\d{4}-\d{2}-\d{2}/g) ?? []).sort()[0] ?? null };
}

/**
 * Đối chiếu bảng dữ kiện của bài tài chính đã đăng với số hiện có. Nhãn nào cũng ghim ngày hoặc kỳ nên bài cũ không tự thành sai:
 * lệch nghĩa là nguồn đã sửa số của đúng kỳ đó, hoặc bài ghi sai. Nhãn lạ và số không đọc được thì để người đối chiếu, không đoán.
 */
export function financeStates(facts: readonly Fact[], locale: Locale, site: FinanceSite): FactState[] {
  const { one } = reader(locale, site, true);
  return facts.map((f) => {
    const label = f.label.trim();
    for (const ref of refsOf(label, locale, site.items)) {
      try {
        const now = one(ref);
        if (now.label === label) return now.value === f.value.trim() ? { state: "match" } : { state: "drift", now: now.value };
      } catch (e) { if (e instanceof Gone) return { state: "off", why: "nguồn không còn số cho đúng kỳ này" }; }
    }
    return { state: "manual" };
  });
}

/**
 * Các sự kiện bài đang nói như chuyện sắp tới, đọc từ nhãn: kỳ công bố lạm phát, cuộc họp Fed, ngày chốt câu hỏi tỉ giá.
 * Giờ tính theo lúc kết quả ra: Fed 14:00 New York, tỉ giá tham chiếu của ECB 16:00 Frankfurt. `what` viết cho ban biên tập.
 */
export function financeEvents(facts: readonly Fact[], locale: Locale): ArticleEvent[] {
  const out = new Map<string, ArticleEvent>(), vi = (day: string) => formatPeriod(day, "daily", "vi");
  const add = (date: string, time: string, zone: string, what: string) => out.set(what, { at: releaseInstant({ indicator: "", reference: "", date, time, zone }), what });
  for (const ref of facts.flatMap((f) => refsOf(f.label.trim(), locale, []))) {
    const month = ref.match(/^(?:release:us-inflation:|radar:us-inflation-)(\d{4}-\d{2})/)?.[1], fed = ref.match(/^radar:fed-(\d{4}-\d{2}-\d{2}):/)?.[1], pair = ref.match(/^radar:eur-usd-(\d{4}-\d{2}-\d{2}):/)?.[1];
    const r = month && RELEASES.find((x) => x.indicator === "us-inflation" && x.reference === month);
    if (r) add(r.date, r.time, r.zone, `Lạm phát Mỹ ${formatPeriod(`${month}-01`, "monthly", "vi")} đã công bố ngày ${vi(r.date)}`);
    if (fed) add(fed, "14:00", "America/New_York", `Fed đã họp xong ngày ${vi(fed)}`);
    if (pair) add(pair, "16:00", "Europe/Berlin", `Câu hỏi tỉ giá EUR/USD đã tới ngày chốt ${vi(pair)}`);
  }
  return [...out.values()].sort((a, b) => a.at.localeCompare(b.at));
}
