/** Radar Index của một đội theo thời gian, cho biểu đồ và các câu "đang lên hay xuống" ở trang trận. Hàm thuần, không đọc đồng hồ. */
export type TrendPoint = { t: number; rating: number };
type Raw = { team_id: number; as_of: string; rating: number };
type Lang = "vi" | "en";

/** Chuỗi của một đội, cũ trước mới sau; một ngày có nhiều lần tính thì giữ lần cuối. */
export function trendSeries(points: readonly Raw[], teamId: number): TrendPoint[] {
  const byDay = new Map<string, TrendPoint>();
  for (const p of points.filter((x) => x.team_id === teamId).toSorted((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of))) byDay.set(p.as_of.slice(0, 10), { t: Date.parse(p.as_of), rating: p.rating });
  return [...byDay.values()];
}

/** Mức đổi so với điểm gần nhất nằm trước mốc `days` ngày tính từ điểm cuối; chưa đủ lịch sử thì null. */
export function trendChange(series: readonly TrendPoint[], days = 28): number | null {
  const last = series.at(-1);
  if (!last) return null;
  const base = series.findLast((p) => p.t <= last.t - days * 86_400_000);
  return base ? last.rating - base.rating : null;
}

/** Radar Index ngay trước trận và ở lần tính đầu tiên sau trận (sau giờ bóng lăn ít nhất 3 giờ). */
export function aroundMatch(series: readonly TrendPoint[], kickoff: string): { before: number; after: number } | null {
  const k = Date.parse(kickoff);
  const before = series.findLast((p) => p.t <= k), after = series.find((p) => p.t >= k + 3 * 3_600_000);
  return before && after ? { before: before.rating, after: after.rating } : null;
}

const num = (v: number, locale: Lang) => Math.round(v).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB");
const signed = (v: number, locale: Lang) => `${Math.round(v) > 0 ? "+" : Math.round(v) < 0 ? "−" : "±"}${num(Math.abs(v), locale)}`;

export function trendLine(locale: Lang, name: string, series: readonly TrendPoint[], days = 28): string | null {
  const last = series.at(-1), change = trendChange(series, days);
  if (!last || change === null) return null;
  const r = Math.round(change);
  if (locale === "vi") return r === 0 ? `${name}: ${num(last.rating, locale)}, đi ngang trong ${days} ngày.` : `${name}: ${num(last.rating, locale)}, ${r > 0 ? "tăng" : "giảm"} ${num(Math.abs(r), locale)} điểm trong ${days} ngày.`;
  return r === 0 ? `${name}: ${num(last.rating, locale)}, flat over ${days} days.` : `${name}: ${num(last.rating, locale)}, ${r > 0 ? "up" : "down"} ${num(Math.abs(r), locale)} points in ${days} days.`;
}

export function afterLine(locale: Lang, name: string, move: { before: number; after: number }): string {
  return `${name}: ${num(move.before, locale)} → ${num(move.after, locale)} (${signed(move.after - move.before, locale)})`;
}

/** Kết quả thật đứng thứ mấy trong ba khả năng mô hình đã khoá. */
export function verdict(locale: Lang, p: { p_home: number; p_draw: number; p_away: number }, outcome: "home" | "draw" | "away"): string {
  const got = outcome === "home" ? p.p_home : outcome === "draw" ? p.p_draw : p.p_away;
  const place = [p.p_home, p.p_draw, p.p_away].filter((v) => v > got).length;
  const pct = `${Math.round(got * 100)}%`;
  if (locale === "vi") return place === 0 ? `Kết quả trùng với khả năng mô hình đánh giá cao nhất (${pct}).` : place === 1 ? `Mô hình xếp kết quả này thứ hai trong ba khả năng (${pct}).` : `Đây là khả năng mô hình đánh giá thấp nhất (${pct}): một bất ngờ so với con số đã khoá.`;
  return place === 0 ? `The result was the outcome the model rated most likely (${pct}).` : place === 1 ? `The model had this result second of the three outcomes (${pct}).` : `This was the outcome the model rated least likely (${pct}): an upset against the locked numbers.`;
}

export const TREND_TEXT: Record<Lang, { title: string; note: string; after: string; afterNote: string; kickoff: string; round: string; roundNote: string; point: (name: string, day: string, value: string) => string }> = {
  vi: { title: "Radar Index của hai đội mùa này", note: "Radar Index tính lại sau mỗi vòng từ kết quả các trận; đường đi lên là đội đang mạnh lên theo thước đo này. Hai đội có thể thuộc hai khoảng điểm khác nhau, nên trục dọc không bắt đầu từ 0.", after: "Radar Index sau trận", afterNote: "So lần tính ngay trước trận với lần tính đầu tiên sau trận; lần tính đó có thể gồm cả các trận khác cùng vòng.", kickoff: "Trận này", round: "Các trận khác cùng vòng", roundNote: "Phần trăm là khả năng mô hình đánh giá cao nhất, đã khoá trước giờ bóng lăn.", point: (name, day, value) => `${name}, ${day}: ${value}` },
  en: { title: "Both teams' Radar Index this season", note: "Radar Index is recalculated after each round from match results; a rising line is a team getting stronger on this measure. The two teams can sit in different ranges, so the vertical axis does not start at zero.", after: "Radar Index after the match", afterNote: "Compares the last calculation before kick-off with the first one after; that one may also include other matches of the round.", kickoff: "This match", round: "Other matches this round", roundNote: "The percentage is the outcome the model rated most likely, locked before kick-off.", point: (name, day, value) => `${name}, ${day}: ${value}` },
};
