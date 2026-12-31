import "server-only";
import { matchNumbers, sideFactsOf, sideNumbersOf } from "./article-audit";
import { extrasAt } from "./fact-extras";
import type { Extras, SiteNumbers } from "./fact-read";
import { matchFacts, recapFacts, sideFacts, type Fact } from "./fact-suggest";
import { getExpectations, getFavourites, getPastMeetings, getPredictions, getRatings, getStakeRuns, type League } from "./football";
import { standings, type Match } from "./football-view";
import type { Locale } from "./i18n";
import { after, before, rankSettled } from "./match-view";
import { scenarios, scoreGrid } from "./score-grid";
import { leagueFeaturesBefore, standoutFacts, standouts, topicsOf } from "./team-features";

/** Số của trang về một trận hay một đội tại một thời điểm: nguồn chung cho gợi ý dữ kiện trong CMS và cho lượt kiểm bài đang đăng. */
export type Site = { facts: Fact[]; topics: string[]; numbers: SiteNumbers };

/** Dữ kiện đáng nói của các đội tại mốc `at`, chỉ dùng các trận trong `prior` và Radar Index có tới lúc `known`: con số đứng đầu hoặc cuối giải, kèm thứ hạng của nó. */
async function notable(locale: Locale, league: League, prior: Match[], teamIds: number[], at: string, known = at) {
  const [expected, ratings] = await Promise.all([getExpectations(league.season_id), getRatings(league.teams.map((t) => t.id), new Date(Date.parse(at) - 40 * 86_400_000).toISOString(), known)]);
  const all = leagueFeaturesBefore(league.teams.map((t) => t.id), prior, at, {
    expectations: new Map(expected.map((e) => [e.match_id, e])), ratings, calendar: league.matches,
    rankOf: (seen) => new Map(standings(league.teams, prior.filter((m) => seen.some((p) => p.id === m.id)), league.tiebreakers).filter((r) => r.played > 0).map((r) => [r.team_id, r.rank])),
  });
  return teamIds.map((id) => {
    const list = standouts(all.find((f) => f.team_id === id)!, all);
    return { facts: standoutFacts(locale, league.teams.find((t) => t.id === id)!.short_name, list), topics: topicsOf(list) };
  });
}

export async function getForecast(matchId: number) {
  const model = (await getPredictions([matchId])).get(matchId)?.model ?? null;
  const grid = model?.reasons.expected_goals ? scoreGrid({ p_draw: model.p_draw, expected: model.reasons.expected_goals, scoreline: model.scoreline }, 8) : null;
  const all = grid && scenarios(grid);
  return model && { ...(all && { scenarios: { both_score: all.both_score, goalless: all.goalless } }), p_home: model.p_home, p_draw: model.p_draw, p_away: model.p_away, scoreline: model.scoreline, expected_goals: model.reasons.expected_goals, ratings: { home: model.reasons.home, away: model.reasons.away } };
}
type Locked = Awaited<ReturnType<typeof getForecast>>;

/** Đọc một lần cho cả bài: trả hàm dựng số tại từng thời điểm. */
export async function getExtras(league: League, match: Match, forecast: Locked): Promise<(at: string) => Extras> {
  const round = match.round === null ? [match] : league.matches.filter((m) => m.round === match.round);
  const [runs, favourites, predictions] = await Promise.all([getStakeRuns(match.id), forecast ? getFavourites() : [], getPredictions(round.map((m) => m.id))]);
  const peers = round.flatMap((m) => {
    const p = predictions.get(m.id)?.model, { home, away } = p?.reasons ?? {};
    return p ? [{ match: m, locked_at: p.locked_at, shares: p, gap: home && away ? Math.abs(home.rating - away.rating) : null }] : [];
  });
  return (at) => extrasAt({ runs, favourites, peers }, match, league.matches, forecast, at);
}

/** Trước trận, với các trận đã xong trong `prior`. */
export async function siteBefore(locale: Locale, league: League, match: Match, prior: Match[], forecast: Locked, extras: (at: string) => Extras, known = match.kickoff_at): Promise<Site> {
  const [home, away] = await notable(locale, league, prior, [match.home_team_id, match.away_team_id], match.kickoff_at, known);
  const facts = matchFacts(locale, sideFactsOf(league, prior, match.home_team_id), sideFactsOf(league, prior, match.away_team_id), forecast);
  return { facts: [...facts, ...home!.facts, ...away!.facts], topics: [...new Set([...home!.topics, ...away!.topics])], numbers: { ...matchNumbers(league, prior, match, forecast, true, await getPastMeetings(match.home_team_id, match.away_team_id)), ...extras(known) } };
}

/** Sau trận. Tính tới đúng giờ đá của trận này: mở lại bài sau nhiều vòng vẫn ra cùng số. null khi trận chưa có kết quả. */
export async function siteAfter(locale: Locale, league: League, match: Match, forecast: Locked): Promise<Site | null> {
  if (match.status !== "finished" || match.home_score === null || match.away_score === null) return null;
  const prior = before(league.matches, match), then = after(league.matches, match);
  const pair = (id: number) => {
    const now = sideFactsOf(league, then, id);
    // Trận khác cùng tối còn làm đổi hạng thì không gợi ý "hạng sau trận": người đọc mở bảng hôm sau sẽ thấy số khác.
    return { before: sideFactsOf(league, prior, id), after: rankSettled(league.matches, match, (played) => sideFactsOf(league, played, id).rank) ? now : { ...now, rank: null } };
  };
  return { facts: recapFacts(locale, { home: match.home_score, away: match.away_score }, pair(match.home_team_id), pair(match.away_team_id), forecast), topics: [], numbers: matchNumbers(league, then, match, forecast, true, await getPastMeetings(match.home_team_id, match.away_team_id)) };
}

export async function siteTeam(locale: Locale, league: League, teamId: number, prior: Match[], at: string): Promise<Site> {
  const [extra] = await notable(locale, league, prior, [teamId], at);
  return { facts: [...sideFacts(locale, sideFactsOf(league, prior, teamId)), ...extra!.facts], topics: extra!.topics, numbers: { kickoff_at: null, table: true, forecast: null, sides: [sideNumbersOf(league, prior, teamId, null)] } };
}
