import type { ArticleBody } from "./article-check.ts";
import { sideFacts, type Fact, type SideFacts } from "./fact-suggest.ts";
import type { Locale } from "./i18n.ts";
import type { IndicatorData } from "./indicator-load.ts";
import { formatPeriod, formatValue, withUnit } from "./indicator-view.ts";
import { HIT_RATE_MIN, type Total } from "./scoreboard-view.ts";

/**
 * Số sống của bài giải thích: một dòng dữ kiện mang mã tham chiếu, lúc mở bài thì giá trị lấy từ số mới nhất của trang.
 * Câu nào gắn `{{Nhãn}}`, bảng và biểu đồ đều đổi theo. Giá trị và ngày lưu trong bài chỉ dùng khi không đọc được số mới,
 * nên người đọc luôn thấy một con số có thật kèm đúng ngày của nó. Các dạng mã:
 *   indicator:eur-usd        giá trị mới nhất của chỉ số
 *   team:arsenal:points      số của đội ở mùa đang hiện: rank, points, played, scored, conceded
 *   radar:scored             bảng điểm Radar AI: scored (số trận đã chấm), brier, hits
 * Chỉ bài giải thích mới có số sống: nhận định và tin ghi số của lúc viết, sửa số sau đó là sửa lịch sử. Hàm thuần.
 */
/** `as_of`: ngày của số, viết sẵn theo ngôn ngữ của bài. */
export type LiveTag = { ref: string; as_of: string; source: string };
export type LiveFact = Fact & { live: LiveTag };
export type LiveNeeds = { indicators: boolean; teams: string[]; radar: boolean };
/** `today`: ngày đọc số, dạng YYYY-MM-DD theo giờ Việt Nam. `as_of` của đội: ngày trận gần nhất đã có kết quả. */
export type LiveSite = {
  indicators: readonly Pick<IndicatorData, "indicator" | "points" | "derived">[];
  teams: ReadonlyMap<string, { side: SideFacts; as_of: string; attribution: string }>;
  radar: Total | null;
  today: string;
};

const TEAM = ["rank", "points", "played", "scored", "conceded"] as const, RADAR = ["scored", "brier", "hits"] as const;
type Ref = { on: "indicator"; slug: string } | { on: "team"; slug: string; what: (typeof TEAM)[number] } | { on: "radar"; what: (typeof RADAR)[number] };
/** Gói miễn phí của Workers cho 50 lượt hỏi mỗi yêu cầu. Đo 28/12/2026: bài có số của ba đội ở ba giải, chỉ số và bảng điểm tốn 41 lượt, chưa kể trận gắn kèm. */
export const LIVE_TEAMS_MAX = 2;
/** Trang chỉ đổi số ở loại bài này. */
export const canLive = (kind: string) => kind === "explainer";

export function readRef(ref: unknown): Ref | null {
  const [, on, slug, what] = (typeof ref === "string" ? ref : "").match(/^(indicator|team|radar):([a-z0-9-]+)(?::([a-z]+))?$/) ?? [];
  if (on === "indicator" && !what) return { on, slug: slug! };
  if (on === "team") { const w = TEAM.find((x) => x === what); return w ? { on, slug: slug!, what: w } : null; }
  if (on === "radar" && !what) { const w = RADAR.find((x) => x === slug); return w ? { on, what: w } : null; }
  return null;
}

/** Phải đọc những gì cho các mã này. */
export function liveNeeds(refs: readonly string[]): LiveNeeds {
  const list = refs.flatMap((r) => readRef(r) ?? []);
  return { indicators: list.some((r) => r.on === "indicator"), teams: [...new Set(list.flatMap((r) => (r.on === "team" ? [r.slug] : [])))].slice(0, LIVE_TEAMS_MAX), radar: list.some((r) => r.on === "radar") };
}

const TEXT = {
  vi: { latest: (n: string) => `${n} (mới nhất)`, radar: { scored: "Số trận đã khoá được chấm của Radar AI", brier: "Điểm Brier trung bình của Radar AI", hits: "Tỉ lệ trận Radar AI chọn đúng" }, board: "Bảng điểm Radar AI" },
  en: { latest: (n: string) => `${n} (latest)`, radar: { scored: "Locked Radar AI forecasts scored so far", brier: "Average Radar AI Brier score", hits: "Share of matches Radar AI called right" }, board: "Radar AI scoreboard" },
} as const;

/** Mã → nhãn, giá trị và ngày hiện tại; null khi trang không còn số này. */
export function liveFact(ref: string, locale: Locale, site: LiveSite): LiveFact | null {
  const r = readRef(ref), text = TEXT[locale];
  if (!r) return null;
  if (r.on === "indicator") {
    const x = site.indicators.find((i) => i.indicator.slug_en === r.slug), last = x?.points.at(-1);
    if (!x || !last) return null;
    const i = x.indicator;
    return { label: text.latest(locale === "vi" ? i.name_vi : i.name_en), value: withUnit(last.value, i, locale), live: { ref, as_of: formatPeriod(last.period, i.frequency, locale), source: (x.derived?.sources ?? [i.source]).map((s) => s.name).join(", ") } };
  }
  if (r.on === "team") {
    const t = site.teams.get(r.slug);
    // `sideFacts` bỏ dòng hạng khi chưa có hạng: nhãn lấy theo đúng thứ tự của nó để dùng chung một cách gọi.
    const rows = t ? sideFacts(locale, { ...t.side, runs: [] }) : [], at = TEAM.filter((k) => k !== "rank" || t?.side.rank !== null).indexOf(r.what), row = rows[at];
    return t && row ? { label: text.latest(row.label), value: row.value, live: { ref, as_of: formatPeriod(t.as_of, "daily", locale), source: "football-data.org" } } : null;
  }
  const s = site.radar;
  // Cùng ngưỡng với trang bảng điểm: ít trận quá thì tỉ lệ đúng chưa nói lên điều gì.
  if (!s || s.scored === 0 || (r.what === "hits" && s.scored < HIT_RATE_MIN)) return null;
  const value = { scored: s.scored.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB"), brier: formatValue(s.brier, 3, locale), hits: `${Math.round(s.hit_rate * 100)}%` }[r.what];
  return { label: text.latest(text.radar[r.what]), value, live: { ref, as_of: formatPeriod(site.today, "daily", locale), source: text.board } };
}

/** Mọi số sống người viết chọn được từ phần đã đọc. */
export function liveChoices(locale: Locale, site: LiveSite): LiveFact[] {
  const refs = [...[...site.teams.keys()].flatMap((slug) => TEAM.map((w) => `team:${slug}:${w}`)), ...RADAR.map((w) => `radar:${w}`), ...site.indicators.map((x) => `indicator:${x.indicator.slug_en}`)];
  return refs.flatMap((r) => liveFact(r, locale, site) ?? []);
}

type Row = ArticleBody["key_numbers"][number];
export const liveRefs = (rows: readonly { live?: LiveTag }[]): string[] => rows.flatMap((k) => (typeof k.live?.ref === "string" ? [k.live.ref] : []));

/** Bảng dữ kiện với giá trị hiện tại. Nhãn giữ nguyên vì câu trong bài gắn theo nhãn; mã không đọc được thì giữ số và ngày đã lưu. */
export function freshRows<T extends Pick<Row, "label" | "value" | "live">>(rows: readonly T[], locale: Locale, site: LiveSite): T[] {
  return rows.map((k) => { const now = k.live && liveFact(k.live.ref, locale, site); return now ? { ...k, value: now.value, live: now.live } : k; });
}

/** Câu ghi nguồn mà điều khoản bắt buộc, cho đúng các nguồn bài đang dùng. */
export function liveNotices(refs: readonly string[], site: LiveSite): string[] {
  const out = refs.flatMap((ref) => {
    const r = readRef(ref);
    if (r?.on === "team") return site.teams.get(r.slug)?.attribution ?? [];
    if (r?.on !== "indicator") return [];
    const x = site.indicators.find((i) => i.indicator.slug_en === r.slug);
    return (x?.derived?.sources ?? (x ? [x.indicator.source] : [])).flatMap((s) => s.attribution ?? []);
  });
  return [...new Set(out)];
}

/** Từ nói chiều hay thứ bậc. Đứng cạnh số sống thì câu sai ngay khi số đổi. */
const FRAGILE: Record<Locale, RegExp> = {
  vi: /(?<![\p{L}])(cao hơn|thấp hơn|nhiều hơn|ít hơn|cao nhất|thấp nhất|kỷ lục|kỉ lục|tăng|giảm|vượt|dẫn đầu|đứng đầu|đứng cuối|cuối bảng|gấp đôi|hôm nay|hôm qua|tuần này|tháng này|năm nay)(?![\p{L}])/iu,
  en: /\b(higher|lower|more than|less than|fewer than|highest|lowest|record|rose|risen|rising|fell|fallen|falling|above|below|up from|down from|leads?|leading|top of|bottom of|doubled|today|yesterday|this week|this month|this year)\b/iu,
};
/** `text`: chữ của một khối, mỗi số sống thay bằng ký tự \uE000. Trả từ đầu tiên làm câu dễ cũ. */
export function fragileWord(text: string, locale: Locale): string | null {
  for (const s of text.split(/(?<=[.!?])\s+|\n/)) { const m = s.includes("\uE000") ? s.match(FRAGILE[locale]) : null; if (m) return m[1]!; }
  return null;
}
