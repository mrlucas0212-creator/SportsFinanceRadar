import "server-only";
import { cache } from "react";
import { clashOf, inMonthFile, monthsOf, packMonth, seasonDays } from "./board";
import { CUP_NAME, CUP_PATH } from "./cup-view";
import { getChampionsLeague, getLeagues, getPredictions } from "./football";
import { standings, type Match, type Team } from "./football-view";
import { dayIn, type BoardGroup } from "./home-text";
import type { Locale } from "./i18n";
import { CUP_EMBLEM, leagueInfo, leaguePath } from "./leagues";
import { matchPath } from "./match-view";

const ZONE = "Asia/Ho_Chi_Minh";
const shown = (m: Match) => m.status !== "cancelled";
/** Mọi giải có số liệu, Champions League riêng. */
export const boardSource = cache(async () => { const [leagues, cup] = await Promise.all([getLeagues(), getChampionsLeague()]); return { leagues, cup }; });

/** Lịch của các trận lọt qua `test`, theo giải, kèm dự đoán đã khoá. `articles`: mã trận tới bài nhận định đã đăng. */
export async function boardGroups(locale: Locale, test: (m: Match) => boolean, articles: ReadonlyMap<number, string> = new Map()): Promise<BoardGroup[]> {
  const { leagues, cup } = await boardSource();
  const picked = leagues.map((l) => l.matches.filter((m) => shown(m) && test(m))), cupMatches = cup?.matches.filter((m) => shown(m) && test(m)) ?? [];
  const domestic = new Set(leagues.flatMap((l) => l.teams.map((t) => t.slug)));
  const predictions = await getPredictions([...picked.flat(), ...cupMatches].map((m) => m.id).sort((a, b) => a - b));
  const LETTER = { win: "W", draw: "D", loss: "L" } as const;
  const slim = (teams: ReadonlyMap<number, Team>, m: Match, table?: ReadonlyMap<number, { rank: number; played: number; form: string }>) => {
    const side = (id: number) => { const t = teams.get(id)!, row = table?.get(id); return { name: t.short_name, slug: domestic.has(t.slug) ? t.slug : null, code: t.code ?? null, crest: t.crest ?? null, ...(row && { rank: row.rank, form: row.form }) }; };
    const p = predictions.get(m.id)?.model, top = p?.scoreline?.reduce((a, b) => (b.p > a.p ? b : a)), done = m.status === "finished";
    // Thứ hạng là của hôm nay, nên chỉ dùng để giới thiệu trận chưa đá.
    const clash = done ? null : clashOf(table?.get(m.home_team_id), table?.get(m.away_team_id), teams.size);
    return {
      id: m.id, iso: m.kickoff_at, confirmed: m.kickoff_confirmed, done, home: side(m.home_team_id), away: side(m.away_team_id),
      score: m.home_score !== null && m.away_score !== null ? [m.home_score, m.away_score] as [number, number] : null,
      href: matchPath(locale, m), p: p ? [p.p_home, p.p_draw, p.p_away] as [number, number, number] : null,
      ...(top && { likely: [top.home, top.away, top.p] as [number, number, number] }), ...(articles.has(m.id) && { article: articles.get(m.id)! }),
      ...(m.status === "postponed" && { off: true as const }), ...(clash && { clash }),
    };
  };
  const byId = (teams: readonly Team[]) => new Map(teams.map((t) => [t.id, t]));
  return [
    ...(cup ? [{ key: "champions-league", name: CUP_NAME, href: CUP_PATH(locale), emblem: CUP_EMBLEM, matches: cupMatches.map((m) => slim(byId(cup.teams), m)) }] : []),
    ...leagues.map((l, i) => {
      const teams = byId(l.teams), table = new Map(standings(l.teams, l.matches, l.tiebreakers).filter((r) => r.played > 0).map((r) => [r.team_id, { rank: r.rank, played: r.played, form: r.form.map((f) => LETTER[f]).join("") }]));
      return { key: l.key, name: leagueInfo(l.key).name[locale], href: leaguePath(locale, l.key), emblem: leagueInfo(l.key).emblem, matches: picked[i]!.map((m) => slim(teams, m, table)) };
    }),
  ];
}

/** Số trận từng ngày của mọi giải, theo ngày Việt Nam; trận chưa chốt giờ theo ngày của nguồn. */
export const boardDays = cache(async () => {
  const { leagues, cup } = await boardSource();
  return seasonDays([...leagues.flatMap((l) => l.matches), ...(cup?.matches ?? [])].filter(shown).map((m) => (m.kickoff_confirmed ? dayIn(m.kickoff_at, ZONE) : m.kickoff_at.slice(0, 10))));
});
export const boardMonths = async () => monthsOf(await boardDays());
export const boardMonth = async (locale: Locale, month: string) => packMonth(await boardGroups(locale, (m) => inMonthFile(m.kickoff_at, month)));
