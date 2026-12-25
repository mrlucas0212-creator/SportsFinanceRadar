import { getChampionsLeague, getExpectations, getLeagues } from "@/lib/football";
import { modelHealth } from "@/lib/scoreboard-view";
import { getIndicators } from "@/lib/indicators";
import { footballStatus, type Status } from "@/lib/status";

// Dựng một lần cùng trang: thời điểm ghi ở đây chính là lúc dữ liệu trên trang được chụp.
export const dynamic = "force-static";

export async function GET() {
  const now = new Date();
  const [leagues, cup, indicators] = await Promise.all([getLeagues(), getChampionsLeague(), getIndicators()]);
  const expectations = await Promise.all(leagues.map((l) => getExpectations(l.season_id)));
  const status: Status = {
    built_at: now.toISOString(),
    football: [...leagues.map((l) => footballStatus(l.key, l.matches, now)), ...(cup ? [footballStatus("champions-league", cup.matches, now)] : [])],
    model: { all: modelHealth(leagues.flatMap((l) => l.matches), expectations.flat(), now), leagues: leagues.map((l, k) => ({ league: l.key, ...modelHealth(l.matches, expectations[k]!, now) })) },
    finance: indicators.map((i) => ({ slug: i.indicator.slug_en, frequency: i.indicator.frequency, latest_period: i.points.at(-1)?.period ?? null, fetched_at: i.fetched_at, mode: i.mode })),
  };
  return Response.json(status, { headers: { "X-Robots-Tag": "noindex" } });
}
