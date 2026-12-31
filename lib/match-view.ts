import type { Tiebreaker } from "../packages/engine/rules/league.ts";
import { standings, type Match, type Result, type Team } from "./football-view.ts";
import type { Locale } from "./i18n.ts";
import { isTimed, outingsBefore } from "./team-features.ts";

export type Outcome = "home" | "draw" | "away";
export type Shares = { p_home: number; p_draw: number; p_away: number };

export const MATCHES: Record<Locale, string> = { vi: "/vi/tran-dau", en: "/en/matches" };
export const matchPath = (locale: Locale, m: Pick<Match, "slug_vi" | "slug_en">) => `${MATCHES[locale]}/${locale === "vi" ? m.slug_vi : m.slug_en}`;

export function outcomeOf(m: Pick<Match, "status" | "home_score" | "away_score">): Outcome | null {
  if (m.status !== "finished" || m.home_score === null || m.away_score === null) return null;
  return m.home_score > m.away_score ? "home" : m.home_score < m.away_score ? "away" : "draw";
}

/** Đổi ra phần trăm nguyên mà tổng vẫn đúng 100 (phần dư lớn nhất được làm tròn lên trước). */
export function percents(parts: number[]): number[] {
  const total = parts.reduce((a, b) => a + b, 0);
  const exact = parts.map((p) => (p / total) * 100);
  const out = exact.map(Math.floor);
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < missing; k++) out[order[k]![1]]!++;
  return out;
}

export type RangeRow = { key: Outcome; p: number; low: number; high: number };
/** Khoảng 90% của ba xác suất, đã làm tròn ra phần trăm và luôn ôm lấy con số đang hiện trên thanh. Bản khoá không ghi khoảng thì null. */
export function rangeRows(forecast: Shares & { reasons: { range?: { home: [number, number]; draw: [number, number]; away: [number, number] } } }): RangeRow[] | null {
  const { range } = forecast.reasons;
  if (!range) return null;
  const shown = percents([forecast.p_home, forecast.p_draw, forecast.p_away]);
  return (["home", "draw", "away"] as const).map((key, i) => ({ key, p: shown[i]!, low: Math.min(shown[i]!, Math.round(range[key][0] * 100)), high: Math.max(shown[i]!, Math.round(range[key][1] * 100)) }));
}

/** Điểm Brier ba kết quả: 0 là đoán chắc và đúng, 2 là đoán chắc và sai. Thấp hơn là tốt hơn. */
export function brier(p: Shares, outcome: Outcome): number {
  const hit = (o: Outcome) => (o === outcome ? 1 : 0);
  return (p.p_home - hit("home")) ** 2 + (p.p_draw - hit("draw")) ** 2 + (p.p_away - hit("away")) ** 2;
}
export const shareOf = (p: Shares, outcome: Outcome) => (outcome === "home" ? p.p_home : outcome === "draw" ? p.p_draw : p.p_away);

/** Trận coi như đã có kết quả hai giờ sau giờ bóng lăn: CSDL không ghi lúc kết quả về. */
const LENGTH = 2 * 3_600_000;
export const doneBy = (matches: readonly Match[], at: string) => matches.filter((m) => m.status === "finished" && Date.parse(m.kickoff_at) + LENGTH <= Date.parse(at));

/** Các trận của mùa đã đá xong trước giờ bóng lăn của `m`: trang trận chỉ được dùng những gì biết trước trận. Trận bóng lăn sớm hơn 45 phút thì lúc đó còn đang đá, không được tính. */
export const before = (matches: readonly Match[], m: Match) => doneBy(matches, m.kickoff_at);

/** Các trận đã có kết quả khi `m` vừa hết giờ. */
export const after = (matches: readonly Match[], m: Match) => matches.filter((x) => x.status === "finished" && x.kickoff_at <= m.kickoff_at);

const EVENING = 8 * 3_600_000;
/**
 * Hạng lúc `m` hết giờ có còn đúng khi các trận cùng ngày đá xong không. Trận bóng lăn sau đó mà chưa có kết quả thì chưa biết: coi là chưa chắc.
 * `rankOf` xếp bảng từ các trận đưa vào.
 */
export function rankSettled(matches: readonly Match[], m: Match, rankOf: (played: Match[]) => number | null): boolean {
  const end = Date.parse(m.kickoff_at) + EVENING;
  const later = matches.filter((x) => x.kickoff_at > m.kickoff_at && Date.parse(x.kickoff_at) <= end && x.status !== "postponed" && x.status !== "cancelled");
  if (later.length === 0) return true;
  const now = after(matches, m);
  return later.every((x) => x.status === "finished") && rankOf(now) === rankOf([...now, ...later]);
}

export type Side = {
  rank: number | null;
  played: number;
  points: number;
  form: Result[];
  goals_for: number;
  goals_against: number;
  /** Thành tích riêng trên sân nhà (với đội chủ nhà) hoặc sân khách (với đội khách). */
  venue: { won: number; drawn: number; lost: number };
};

export function sideSummary(teams: Team[], prior: Match[], teamId: number, atHome: boolean, tiebreakers: Tiebreaker[] | null = null): Side {
  const row = standings(teams, prior, tiebreakers).find((r) => r.team_id === teamId)!;
  const venue = { won: 0, drawn: 0, lost: 0 };
  for (const m of prior) {
    if ((atHome ? m.home_team_id : m.away_team_id) !== teamId) continue;
    const gap = (m.home_score! - m.away_score!) * (atHome ? 1 : -1);
    venue[gap > 0 ? "won" : gap < 0 ? "lost" : "drawn"]++;
  }
  // Chưa đá trận nào thì mọi đội "đồng hạng 1": không có thứ hạng để nói.
  return { rank: row.played === 0 ? null : row.rank, played: row.played, points: row.points, form: row.form, goals_for: row.gf, goals_against: row.ga, venue };
}

/**
 * Số ngày trọn từ trận liền trước của đội ở giải này tới giờ bóng lăn. `calendar` là lịch đầy đủ của giải: trận đã lên lịch mà chưa đá cũng tính.
 * null khi trước đó đội không có trận nào, hoặc trận liền trước chưa chốt giờ. Chỉ biết các trận của giải: đội có thể đã đá cúp ở giữa.
 */
export function restDays(calendar: readonly Match[], teamId: number, kickoffAt: string): number | null {
  const last = outingsBefore(calendar, teamId, kickoffAt).at(-1);
  return last && isTimed(last) ? Math.floor((Date.parse(kickoffAt) - Date.parse(last.kickoff_at)) / 86_400_000) : null;
}

/** Những lần hai đội đã gặp nhau trong mùa, mới nhất trước. */
export const meetings = (prior: Match[], a: number, b: number) =>
  prior.filter((m) => (m.home_team_id === a && m.away_team_id === b) || (m.home_team_id === b && m.away_team_id === a)).sort((x, y) => y.kickoff_at.localeCompare(x.kickoff_at));

export type PastResult = { season_year: number; played_on: string; home_team_id: number; away_team_id: number; home_score: number; away_score: number };
export type PastSummary = {
  /** Mới nhất trước. */
  rows: PastResult[];
  /** Tính theo hai đội của trận hôm nay: đội chủ nhà hôm nay thắng, hoà, đội khách hôm nay thắng. */
  home_wins: number; draws: number; away_wins: number;
  home_goals: number; away_goals: number;
  /** Riêng những lần đội chủ nhà hôm nay cũng đá sân nhà. */
  here: { played: number; won: number; drawn: number; lost: number };
  first_year: number;
};

/** Gộp các lần hai đội gặp nhau ở giải trong những mùa trước. Không có lần nào thì null. */
export function pastSummary(all: PastResult[], homeId: number, awayId: number): PastSummary | null {
  const rows = all
    .filter((m) => (m.home_team_id === homeId && m.away_team_id === awayId) || (m.home_team_id === awayId && m.away_team_id === homeId))
    .sort((a, b) => b.played_on.localeCompare(a.played_on));
  if (rows.length === 0) return null;
  const out: PastSummary = { rows, home_wins: 0, draws: 0, away_wins: 0, home_goals: 0, away_goals: 0, here: { played: 0, won: 0, drawn: 0, lost: 0 }, first_year: Math.min(...rows.map((r) => r.season_year)) };
  for (const m of rows) {
    const same = m.home_team_id === homeId;
    const [mine, theirs] = same ? [m.home_score, m.away_score] : [m.away_score, m.home_score];
    out.home_goals += mine;
    out.away_goals += theirs;
    if (mine > theirs) out.home_wins++; else if (mine === theirs) out.draws++; else out.away_wins++;
    if (same) {
      out.here.played++;
      if (mine > theirs) out.here.won++; else if (mine === theirs) out.here.drawn++; else out.here.lost++;
    }
  }
  return out;
}
