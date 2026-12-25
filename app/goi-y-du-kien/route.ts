import { matchFacts, recapFacts, sideFacts, type SideFacts } from "@/lib/fact-suggest";
import { getExpectations, getLeagues, getPredictions, getRatings, type League } from "@/lib/football";
import { LEAGUES } from "@/lib/leagues";
import { leagueFeaturesBefore, standoutFacts, standouts, topicsOf } from "@/lib/team-features";
import { standings } from "@/lib/football-view";
import { before } from "@/lib/match-view";
import { currentRuns } from "@/lib/streaks";

// Gợi ý "Bảng dữ kiện" cho biểu mẫu soạn bài. Chỉ trả các con số đã công khai trên trang trận và trang đội, nên không cần đăng nhập.
export const dynamic = "force-dynamic";

/** Dữ kiện đáng nói của một đội tại mốc `at`: con số đứng đầu hoặc cuối giải, kèm thứ hạng của nó. */
async function notable(locale: "vi" | "en", league: League, teamId: number, at: string) {
  const [expected, ratings] = await Promise.all([getExpectations(league.season_id), getRatings(league.teams.map((t) => t.id), new Date(Date.parse(at) - 40 * 86_400_000).toISOString())]);
  const all = leagueFeaturesBefore(league.teams.map((t) => t.id), league.matches, at, {
    expectations: new Map(expected.map((e) => [e.match_id, e])), ratings,
    rankOf: (prior) => new Map(standings(league.teams, league.matches.filter((m) => prior.some((p) => p.id === m.id)), league.tiebreakers).filter((r) => r.played > 0).map((r) => [r.team_id, r.rank])),
  });
  const list = standouts(all.find((f) => f.team_id === teamId)!, all);
  return { facts: standoutFacts(locale, league.teams.find((t) => t.id === teamId)!.short_name, list), topics: topicsOf(list) };
}

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const locale = query.get("lang") === "en" ? "en" : "vi";
  const id = (key: string) => { const v = Number(query.get(key)); return Number.isInteger(v) && v > 0 ? v : null; };
  const matchId = id("match"), teamId = id("team");
  if (matchId === null && teamId === null) return reply({ error: "Thiếu trận hoặc đội." }, 400);
  const leagues = await getLeagues();

  if (matchId !== null) {
    const league = leagues.find((l) => l.matches.some((m) => m.id === matchId));
    const match = league?.matches.find((m) => m.id === matchId);
    if (!league || !match) return reply({ facts: [], note: "Trận này không thuộc giải nào có bảng xếp hạng trên trang (ví dụ trận cúp), nên chưa có gợi ý." });
    // Chỉ dùng các trận trước trận này, đúng như trang trận.
    const prior = before(league.matches, match);
    const sideIn = (matches: typeof prior) => {
      const table = standings(league.teams, matches, league.tiebreakers);
      return (teamId: number): SideFacts => {
        const row = table.find((r) => r.team_id === teamId)!;
        return { name: league.teams.find((t) => t.id === teamId)!.short_name, rank: row.played === 0 ? null : row.rank, played: row.played, points: row.points, goals_for: row.gf, goals_against: row.ga, runs: currentRuns(matches, teamId) };
      };
    };
    const side = sideIn(prior);
    const model = (await getPredictions([matchId])).get(matchId)?.model ?? null;
    if (query.get("after") === "1") {
      if (match.status !== "finished" || match.home_score === null || match.away_score === null) return reply({ facts: [], note: "Trận chưa có kết quả trên trang nên chưa có số sau trận." });
      // Tính tới đúng giờ đá của trận này: mở lại bài sau nhiều vòng vẫn ra cùng số.
      const then = sideIn(league.matches.filter((m) => m.status === "finished" && m.kickoff_at <= match.kickoff_at));
      const pair = (teamId: number) => ({ before: side(teamId), after: then(teamId) });
      const forecast = model && { p_home: model.p_home, p_draw: model.p_draw, p_away: model.p_away, scoreline: model.scoreline, expected_goals: model.reasons.expected_goals };
      return reply({ facts: recapFacts(locale, { home: match.home_score, away: match.away_score }, pair(match.home_team_id), pair(match.away_team_id), forecast), topics: ["Radar AI", "Brier"], rules: LEAGUES.find((l) => l.key === league.key)!.name[locale] });
    }
    const facts = matchFacts(locale, side(match.home_team_id), side(match.away_team_id), model && { p_home: model.p_home, p_draw: model.p_draw, p_away: model.p_away, expected_goals: model.reasons.expected_goals });
    const [home, away] = [await notable(locale, league, match.home_team_id, match.kickoff_at), await notable(locale, league, match.away_team_id, match.kickoff_at)];
    // `rules`: tên giải, là thẻ riêng của mục điều lệ xếp hạng của giải đó trong kho (thẻ kho dùng tên tiếng Việt); CMS luôn đưa mục này lên đầu.
    // Bài về một trận luôn liên quan tới cách đọc con số của mô hình; các chủ đề còn lại đến từ điều đáng nói của hai đội.
    return reply({ facts: [...facts, ...home.facts, ...away.facts], topics: [...new Set([...home.topics, ...away.topics, "Radar AI", "hoà"])], rules: LEAGUES.find((l) => l.key === league.key)!.name[locale] });
  }

  const league = leagues.find((l) => l.teams.some((t) => t.id === teamId));
  if (!league) return reply({ facts: [], note: "Đội này không thuộc giải nào có bảng xếp hạng trên trang, nên chưa có gợi ý." });
  const row = standings(league.teams, league.matches, league.tiebreakers).find((r) => r.team_id === teamId)!;
  const extra = await notable(locale, league, teamId!, new Date().toISOString());
  return reply({ topics: extra.topics, facts: [...sideFacts(locale, { name: league.teams.find((t) => t.id === teamId)!.short_name, rank: row.played === 0 ? null : row.rank, played: row.played, points: row.points, goals_for: row.gf, goals_against: row.ga, runs: currentRuns(league.matches, teamId!) }), ...extra.facts] });
}
