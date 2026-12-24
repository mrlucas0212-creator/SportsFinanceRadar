import { matchFacts, sideFacts, type SideFacts } from "@/lib/fact-suggest";
import { getLeagues, getPredictions } from "@/lib/football";
import { standings } from "@/lib/football-view";
import { before } from "@/lib/match-view";
import { currentRuns } from "@/lib/streaks";

// Gợi ý "Bảng dữ kiện" cho biểu mẫu soạn bài. Chỉ trả các con số đã công khai trên trang trận và trang đội, nên không cần đăng nhập.
export const dynamic = "force-dynamic";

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
    const table = standings(league.teams, prior, league.tiebreakers);
    const side = (teamId: number): SideFacts => {
      const row = table.find((r) => r.team_id === teamId)!;
      return { name: league.teams.find((t) => t.id === teamId)!.short_name, rank: row.played === 0 ? null : row.rank, played: row.played, points: row.points, goals_for: row.gf, goals_against: row.ga, runs: currentRuns(prior, teamId) };
    };
    const model = (await getPredictions([matchId])).get(matchId)?.model ?? null;
    return reply({ facts: matchFacts(locale, side(match.home_team_id), side(match.away_team_id), model && { p_home: model.p_home, p_draw: model.p_draw, p_away: model.p_away, expected_goals: model.reasons.expected_goals }) });
  }

  const league = leagues.find((l) => l.teams.some((t) => t.id === teamId));
  if (!league) return reply({ facts: [], note: "Đội này không thuộc giải nào có bảng xếp hạng trên trang, nên chưa có gợi ý." });
  const row = standings(league.teams, league.matches, league.tiebreakers).find((r) => r.team_id === teamId)!;
  return reply({ facts: sideFacts(locale, { name: league.teams.find((t) => t.id === teamId)!.short_name, rank: row.played === 0 ? null : row.rank, played: row.played, points: row.points, goals_for: row.gf, goals_against: row.ga, runs: currentRuns(league.matches, teamId!) }) });
}
