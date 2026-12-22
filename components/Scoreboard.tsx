import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import { getExpectations, getLeague, getScoreTotals } from "@/lib/football";
import { teamPath } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchPath } from "@/lib/match-view";
import { glossaryPath, termById } from "@/lib/glossary";
import { methodPath } from "@/lib/method-text";
import { luckTable, retroScore, scoreboardAlternates, scoreboardText, upsets } from "@/lib/scoreboard-view";
import { LEDGER_URL } from "@/lib/site";
import { stakePercent } from "@/lib/stakes-view";
import { summaryText } from "@/lib/summary-view";

export function scoreboardMetadata(locale: Locale): Metadata {
  const text = scoreboardText(locale);
  return { title: text.title, description: text.description, alternates: scoreboardAlternates(locale) };
}

const fixed = (x: number, digits: number, locale: Locale) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const gap = (x: number, locale: Locale) => `${x > 0.05 ? "+" : x < -0.05 ? "−" : ""}${fixed(Math.abs(x), 1, locale)}`;

export async function ScoreboardView({ locale }: { locale: Locale }) {
  const text = scoreboardText(locale);
  const league = await getLeague();
  const [totals, expectations] = await Promise.all([getScoreTotals(), league ? getExpectations(league.season_id) : []]);
  const retro = league ? retroScore(league.matches, expectations) : null;
  const surprises = league && retro ? upsets(league.matches, expectations) : [];
  const luck = league && retro ? luckTable(league.matches, expectations) : [];
  const team = (id: number) => league!.teams.find((t) => t.id === id)!;
  const shown = totals.filter((t): t is typeof t & { source: "model" | "mystic" } => t.source === "model" || t.source === "mystic");
  return (
    <article>
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 max-w-3xl text-lg">{text.intro}</p>

      <section aria-labelledby="da-khoa" className="mt-10">
        <h2 id="da-khoa" className="text-xl font-bold">
          {text.officialTitle}
        </h2>
        <p className="mt-2 max-w-3xl">{text.officialIntro}</p>
        {shown.length === 0 ? (
          <p className="mt-4 max-w-3xl border border-neutral-300 p-4">{text.officialEmpty}</p>
        ) : (
          <table className="mt-4 w-full max-w-3xl text-left tabular-nums">
            <thead className="border-b-2 border-neutral-900 text-sm">
              <tr>
                <th scope="col" className="py-2">{text.source}</th>
                <th scope="col" className="py-2 text-right">{text.scored}</th>
                <th scope="col" className="py-2 text-right">{text.brier}</th>
                <th scope="col" className="py-2 text-right">{text.hitRate}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.source} className="border-b border-neutral-200">
                  <th scope="row" className="py-2 font-semibold">{text.sources[t.source]}</th>
                  <td className="py-2 text-right">{t.scored}</td>
                  <td className="py-2 text-right">{fixed(t.brier, 3, locale)}</td>
                  <td className="py-2 text-right">{stakePercent(t.hit_rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 max-w-3xl text-sm text-neutral-600">
          <Link href={glossaryPath(locale, termById("brier"))} className="underline">{text.brier}</Link>: {text.brierHelp}{" "}
          <a href={LEDGER_URL} rel="noreferrer" className="underline">{text.ledger}</a>
          {" · "}
          <Link href={methodPath(locale)} className="underline">{summaryText(locale).method}</Link>
        </p>
      </section>

      <section aria-labelledby="kiem-lai" className="mt-12">
        <h2 id="kiem-lai" className="text-xl font-bold">
          {text.retroTitle}
        </h2>
        {!retro ? (
          <p className="mt-2 max-w-3xl">{text.none}</p>
        ) : (
          <>
            <p className="mt-2 max-w-3xl">
              {text.retroIntro(retro.count)} {text.retroVerdict(fixed(retro.brier, 3, locale), fixed(retro.baseline, 3, locale), retro.brier < retro.baseline)} {text.retroHit(Math.round(retro.hit_rate * 100))}
            </p>
            <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.retroCaveat}</p>
            {retro.bins.length > 0 && (
              <>
                <h3 className="mt-6 font-bold">{text.calibrationTitle}</h3>
                <p className="mt-1 max-w-3xl text-sm text-neutral-600">{text.calibrationIntro}</p>
                <table className="mt-3 w-full max-w-xl text-left tabular-nums">
                  <thead className="border-b-2 border-neutral-900 text-sm">
                    <tr>
                      <td />
                      <th scope="col" className="py-2 text-right">{text.said}</th>
                      <th scope="col" className="py-2 text-right">{text.happened}</th>
                      <th scope="col" className="py-2 text-right">{text.calls}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {retro.bins.map((b) => (
                      <tr key={b.from} className="border-b border-neutral-200">
                        <th scope="row" className="py-2 text-sm font-normal text-neutral-600">{text.binRange(Math.round(b.from * 100), Math.round(b.to * 100))}</th>
                        <td className="py-2 text-right">{Math.round(b.predicted * 100)}%</td>
                        <td className="py-2 text-right font-semibold">{Math.round(b.happened * 100)}%</td>
                        <td className="py-2 text-right text-neutral-600">{b.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}
      </section>

      {surprises.length > 0 && (
        <section aria-labelledby="bat-ngo" className="mt-12">
          <h2 id="bat-ngo" className="text-xl font-bold">
            {text.upsetsTitle}
          </h2>
          <p className="mt-2 max-w-3xl">{text.upsetsIntro}</p>
          <ol className="mt-4 max-w-3xl">
            {surprises.map(({ match, outcome, p }) => (
              <li key={match.id} className="border-b border-neutral-200 py-3">
                <Link href={matchPath(locale, match)} className="font-semibold hover:underline">
                  {team(match.home_team_id).name} {match.home_score}–{match.away_score} {team(match.away_team_id).name}
                </Link>
                <span className="block text-sm text-neutral-600">
                  <LocalTime iso={match.kickoff_at} locale={locale} time={false} /> · {text.upset(outcome === "draw" ? null : team(outcome === "home" ? match.home_team_id : match.away_team_id).name, stakePercent(p))}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {luck.length > 0 && (
        <section aria-labelledby="ky-vong" className="mt-12">
          <h2 id="ky-vong" className="text-xl font-bold">
            {text.luckTitle}
          </h2>
          <p className="mt-2 max-w-3xl">{text.luckIntro}</p>
          <table className="mt-4 w-full max-w-3xl text-left tabular-nums">
            <thead className="border-b-2 border-neutral-900 text-sm">
              <tr>
                <th scope="col" className="py-2">{text.team}</th>
                <th scope="col" className="py-2 text-right">{text.played}</th>
                <th scope="col" className="py-2 text-right">{text.points}</th>
                <th scope="col" className="py-2 text-right">{text.expected}</th>
                <th scope="col" className="py-2 text-right">{text.diff}</th>
              </tr>
            </thead>
            <tbody>
              {luck.map((r) => (
                <tr key={r.team_id} className="border-b border-neutral-200">
                  <th scope="row" className="py-2 font-semibold">
                    <Link href={teamPath(locale, team(r.team_id).slug)} className="hover:underline">{team(r.team_id).name}</Link>
                  </th>
                  <td className="py-2 text-right">{r.played}</td>
                  <td className="py-2 text-right">{r.points}</td>
                  <td className="py-2 text-right">{fixed(r.expected, 1, locale)}</td>
                  <td className="py-2 text-right font-semibold">{gap(r.diff, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.luckNote}</p>
        </section>
      )}
    </article>
  );
}
