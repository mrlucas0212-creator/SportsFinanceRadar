import { namesOf, type Forecast, type Meeting, type SideNumbers, type SiteNumbers } from "./fact-read.ts";
import type { SideFacts } from "./fact-suggest.ts";
import { standings, type Match, type Team } from "./football-view.ts";
import { restDays, sideSummary, type PastResult } from "./match-view.ts";
import { currentRuns } from "./streaks.ts";
import { isTimed } from "./team-features.ts";
import type { Tiebreaker } from "../packages/engine/rules/league.ts";

/** Kiểm lại bài đang đăng: chọn thời điểm để so và tính số của trang tại thời điểm đó. Hàm thuần; phần đọc CSDL ở `lib/fact-source.ts`. */
export type Table = { teams: Team[]; matches: Match[]; tiebreakers: Tiebreaker[] | null };
export type Audited = { kind: "preview" | "recap" | "analysis" | "explainer" | "finance"; published_at: string; updated_at: string };
/** Kết quả kiểm một bài. `updated_at`: bản đã kiểm; bài sửa sau đó thì kết quả này hết hiệu lực. */
export type AuditIssue = { kind: "number" | "text"; where: string; text: string };
export type ArticleAudit = { id: number; slug: string; lang: "vi" | "en"; updated_at: string; matched: number; manual: number; issues: AuditIssue[]; /** Sự kiện bài nói như chuyện sắp tới; qua giờ đó thì lời văn đã cũ. */ events?: ArticleEvent[] };
export type ArticleEvent = { at: string; what: string };
export type AuditFile = { built_at: string; articles: ArticleAudit[] };

/** Trận coi như đã có kết quả hai giờ sau giờ bóng lăn: CSDL không ghi lúc kết quả về. */
const LENGTH = 2 * 3_600_000;
export const doneBy = (matches: readonly Match[], at: string) => matches.filter((m) => m.status === "finished" && Date.parse(m.kickoff_at) + LENGTH <= Date.parse(at));

export function sideFactsOf(table: Table, prior: Match[], teamId: number): SideFacts {
  const row = standings(table.teams, prior, table.tiebreakers).find((r) => r.team_id === teamId)!;
  return { name: table.teams.find((t) => t.id === teamId)!.short_name, rank: row.played === 0 ? null : row.rank, played: row.played, points: row.points, goals_for: row.gf, goals_against: row.ga, runs: currentRuns(prior, teamId) };
}

export function sideNumbersOf(table: Table, prior: Match[], teamId: number, kickoffAt: string | null): SideNumbers {
  const team = table.teams.find((t) => t.id === teamId)!;
  const home = sideSummary(table.teams, prior, teamId, true, table.tiebreakers), away = sideSummary(table.teams, prior, teamId, false, table.tiebreakers);
  const mine = prior.filter((m) => m.home_team_id === teamId || m.away_team_id === teamId).sort((a, b) => b.kickoff_at.localeCompare(a.kickoff_at));
  return {
    names: namesOf(team), rank: home.rank, played: home.played, points: home.points, goals_for: home.goals_for, goals_against: home.goals_against, home: home.venue, away: away.venue,
    results: mine.map((m): [number, number] => (m.home_team_id === teamId ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!])),
    games: mine.map((m) => (m.home_team_id === teamId ? { f: m.home_score!, a: m.away_score!, at: m.kickoff_at, home: true } : { f: m.away_score!, a: m.home_score!, at: m.kickoff_at, home: false })),
    rest: kickoffAt === null ? null : restDays(table.matches, teamId, kickoffAt),
  };
}

/** `past`: kết quả các mùa trước giữa hai đội. Cộng với các lần gặp trong `prior` thành lịch sử đối đầu mà trang có. */
export function matchNumbers(table: Table, prior: Match[], match: Match, forecast: Forecast | null, league = true, past: readonly PastResult[] = []): SiteNumbers {
  const pair = (h: number, a: number) => (h === match.home_team_id && a === match.away_team_id) || (h === match.away_team_id && a === match.home_team_id);
  const meetings: Meeting[] = [
    ...prior.filter((m) => pair(m.home_team_id, m.away_team_id)).map((m): Meeting => ({ at: m.kickoff_at, home: m.home_team_id === match.home_team_id ? 0 : 1, score: [m.home_score!, m.away_score!] })),
    ...past.filter((p) => pair(p.home_team_id, p.away_team_id) && p.played_on < match.kickoff_at).map((p): Meeting => ({ at: p.played_on, home: p.home_team_id === match.home_team_id ? 0 : 1, score: [p.home_score, p.away_score] })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return { kickoff_at: match.kickoff_at, table: league, forecast, meetings, sides: [match.home_team_id, match.away_team_id].map((id) => sideNumbersOf(table, prior, id, league && isTimed(match) ? match.kickoff_at : null)) };
}

/** Các trận đã biết kết quả tại mốc `at`. */
export type Moment = { prior: Match[]; at: string };
const playedBy = (matches: readonly Match[], teamId: number) => matches.filter((m) => m.home_team_id === teamId || m.away_team_id === teamId).length;

/**
 * Các tập trận dùng để so một bài gắn trận, thời điểm chính đứng đầu. Bài ghi số lúc viết nên số lúc đăng hay lúc sửa cũng là đúng;
 * trận khác đá xong sau đó làm đổi thứ hạng thì bài không sai. Riêng trước giờ bóng lăn, nếu một trong hai đội đã đá thêm trận
 * thì số cũ làm người đọc hiểu nhầm, nên chỉ nhận số mới.
 */
export function matchMoments(matches: Match[], match: Match, article: Audited, now: number): Moment[] {
  const prior = matches.filter((m) => m.status === "finished" && m.kickoff_at < match.kickoff_at);
  const kicked = Date.parse(match.kickoff_at) <= now, written = [article.published_at, article.updated_at];
  if (article.kind === "preview" || match.status !== "finished") {
    const past = written.filter((t) => t < match.kickoff_at).map((t): Moment => ({ prior: doneBy(prior, t), at: t }));
    const same = (list: Match[]) => [match.home_team_id, match.away_team_id].every((id) => playedBy(list, id) === playedBy(prior, id));
    return [{ prior, at: match.kickoff_at }, ...past.filter((m) => kicked || same(m.prior))];
  }
  const after = matches.filter((m) => m.status === "finished" && m.kickoff_at <= match.kickoff_at);
  return [{ prior: after, at: match.kickoff_at }, { prior, at: match.kickoff_at }, ...written.map((t) => ({ prior: doneBy(matches, t), at: t }))];
}

/** Bài gắn đội: bài giải thích phải luôn đúng với hôm nay; các loại khác nói về lúc viết. */
export function teamMoments(matches: Match[], article: Audited, now: string): Moment[] {
  const today = { prior: matches.filter((m) => m.status === "finished"), at: now };
  return article.kind === "explainer" ? [today] : [today, ...[article.published_at, article.updated_at].map((t) => ({ prior: doneBy(matches, t), at: t }))];
}
