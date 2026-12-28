import { getChampionsLeague, getExpectations, getLeagues, getPredictions, getSeasonForecast } from "@/lib/football";
import { isFeatured } from "@/lib/leagues";
import { modelHealth } from "@/lib/scoreboard-view";
import { getIndicators } from "@/lib/indicators";
import { footballStatus, lockDue, type Status } from "@/lib/status";
import { getFedQuestions } from "@/lib/fed-questions";
import { FED_INDICATOR } from "@/lib/fed-view";
import { INFLATION_INDICATOR } from "@/lib/inflation-question";
import { getInflationQuestions } from "@/lib/inflation-questions";
import { getThresholdQuestions } from "@/lib/threshold-questions";
import { THRESHOLD_INDICATORS } from "@/lib/threshold-view";
import { checkSeason, summarise } from "@/lib/data-checks";

// Dựng một lần cùng trang: thời điểm ghi ở đây chính là lúc dữ liệu trên trang được chụp.
export const dynamic = "force-static";

export async function GET() {
  const now = new Date();
  const [leagues, cup, indicators] = await Promise.all([getLeagues(), getChampionsLeague(), getIndicators()]);
  const expectations = await Promise.all(leagues.map((l) => getExpectations(l.season_id)));
  const due = leagues.map((l) => (isFeatured(l.key) ? lockDue(l.matches, now) : []));
  const locked = await getPredictions(due.flat().map((m) => m.id));
  const asOf = async (seasonId: number) => { const at = (await getSeasonForecast(seasonId))?.as_of; return at ? { forecast_as_of: new Date(at).toISOString() } : {}; };
  const [leagueForecasts, cupForecast] = await Promise.all([Promise.all(leagues.map((l) => asOf(l.season_id))), cup ? asOf(cup.season_id) : {}]);
  const status: Status = {
    built_at: now.toISOString(),
    football: [...leagues.map((l, k) => ({ ...footballStatus(l.key, l.matches, now), ...(isFeatured(l.key) && { unlocked: due[k]!.filter((m) => !locked.get(m.id)?.model).length }), ...leagueForecasts[k] })), ...(cup ? [{ ...footballStatus("champions-league", cup.matches, now), ...cupForecast }] : [])],
    model: { all: modelHealth(leagues.flatMap((l) => l.matches), expectations.flat(), now), leagues: leagues.map((l, k) => ({ league: l.key, ...modelHealth(l.matches, expectations[k]!, now) })) },
    checks: [...leagues.map((l) => ({ league: l.key as string, found: summarise(checkSeason(l.matches, now)) })), ...(cup ? [{ league: "champions-league", found: summarise(checkSeason(cup.matches, now, [], { league: false })) }] : [])].filter((c) => c.found.length > 0),
    finance: indicators.map((i) => ({ slug: i.indicator.slug_en, frequency: i.indicator.frequency, latest_period: i.points.at(-1)?.period ?? null, fetched_at: i.fetched_at, mode: i.mode })),
    questions: [...await Promise.all(THRESHOLD_INDICATORS.map(async (i) => { const { open } = await getThresholdQuestions(i.slug_en); return { slug: i.slug_en, closes_on: open?.closes_on ?? null, period: open?.period ?? null }; })), await getFedQuestions().then(({ open }) => ({ slug: FED_INDICATOR.slug_en, closes_on: open?.meets_on ?? null, period: null, locked_once: true })), await getInflationQuestions().then(({ open }) => ({ slug: INFLATION_INDICATOR.slug_en, closes_on: open?.closes_at.slice(0, 10) ?? null, period: null, locked_once: true }))],
  };
  return Response.json(status, { headers: { "X-Robots-Tag": "noindex" } });
}
