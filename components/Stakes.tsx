import Link from "@/components/Link";
import { ByKickoff, LocalTime } from "@/components/LocalTime";
import type { Match, Team } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchPath } from "@/lib/match-view";
import { nextRound, rankByStakes, stakeLines, stakePercent, stakesText, type Stake } from "@/lib/stakes-view";

const TOP = 3;

/** Trang giải: ba trận sắp đá mà kết quả làm đổi cục diện cuối mùa nhiều nhất. Không có trận nào đáng nói thì không hiện gì. */
export function TopStakes({ matches, stakes, teams, locale }: { matches: Match[]; stakes: Map<number, Stake[]>; teams: Team[]; locale: Locale }) {
  const text = stakesText(locale);
  const ranked = rankByStakes(nextRound(matches), stakes).slice(0, TOP);
  if (ranked.length === 0) return null;
  const team = (id: number) => teams.find((t) => t.id === id)!;
  return (
    <section aria-labelledby="dang-xem" className="mt-12">
      <h2 id="dang-xem" className="text-xl font-bold">
        {text.title}
      </h2>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.intro}</p>
      <ol className="mt-4 grid gap-4 lg:grid-cols-3">
        {ranked.map(({ match, lines }) => (
          <ByKickoff key={match.id} iso={match.kickoff_at} confirmed={match.kickoff_confirmed} after={null} before={
          <li className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <Link href={matchPath(locale, match)} className="font-bold hover:underline">
              {team(match.home_team_id).short_name} – {team(match.away_team_id).short_name}
            </Link>
            <p className="text-sm text-neutral-600">
              <LocalTime iso={match.kickoff_at} confirmed={match.kickoff_confirmed} locale={locale} />
            </p>
            {lines.slice(0, 2).map((l) => (
              <p key={`${l.team_id}-${l.kind}`} className="mt-2">
                {text.sentence(team(l.team_id).short_name, l)}
              </p>
            ))}
          </li>
          } />
        ))}
      </ol>
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}

/** Trang trận: bảng "nếu thắng, hoà, thua" cho từng đội và từng suất có chênh lệch đáng nói. */
export function MatchStakes({ match, rows, iterations, teams, locale }: { match: Match; rows: Stake[]; iterations: number | null; teams: Team[]; locale: Locale }) {
  if (rows.length === 0 || iterations === null) return null;
  const text = stakesText(locale);
  const lines = stakeLines(rows, match.home_team_id);
  const team = (id: number) => teams.find((t) => t.id === id)!;
  return (
    <>
      <h3 className="mt-8 font-bold">{text.matchTitle}</h3>
      <p className="mt-2 max-w-3xl">{text.matchIntro(iterations.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB"))}</p>
      {lines.length === 0 ? (
        <p className="mt-2 max-w-3xl">{text.none}</p>
      ) : (
        <table className="mt-4 w-full max-w-2xl tabular-nums">
          <thead className="border-b-2 border-neutral-900 text-left text-sm">
            <tr>
              <th scope="col" className="py-2">{text.columns.what}</th>
              <th scope="col" className="px-2 text-right">{text.columns.win}</th>
              <th scope="col" className="px-2 text-right">{text.columns.draw}</th>
              <th scope="col" className="pl-2 text-right">{text.columns.lose}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={`${l.team_id}-${l.kind}`} className="border-b border-neutral-200">
                <th scope="row" className="py-2 text-left font-normal">{text.what(team(l.team_id).short_name, l.kind)}</th>
                <td className="px-2 text-right">{stakePercent(l.win)}</td>
                <td className="px-2 text-right">{stakePercent(l.draw)}</td>
                <td className="pl-2 text-right">{stakePercent(l.lose)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note}</p>
    </>
  );
}
