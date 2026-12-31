import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { LocalTime } from "@/components/LocalTime";
import { getAnswers, getExpectations, getLeagues, getLockedCalibration, getScoreGroups, getScoreTotals } from "@/lib/football";
import { LEAGUES, leagueInfo } from "@/lib/leagues";
import { teamPath } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchPath } from "@/lib/match-view";
import { glossaryPath, termById } from "@/lib/glossary";
import { methodPath } from "@/lib/method-text";
import { CELL_MIN, EVEN_BRIER, breakdown, cupSplit, duelVerdict, lockedBins, type Bin, HIT_RATE_MIN, luckTable, modelHealth, retroScore, scoreboardAlternates, scoreboardText, sportScores, upsets, scoreboardPath } from "@/lib/scoreboard-view";
import { LEDGER_URL } from "@/lib/site";
import { getSportLeagues } from "@/lib/sports-data";
import { sportInfo, sportPath, type SportKey } from "@/lib/sports";
import { stakePercent } from "@/lib/stakes-view";
import { summaryText } from "@/lib/summary-view";
import { correctionsPath, correctionsText } from "@/lib/corrections-view";
import { CUP_NAME } from "@/lib/cup-view";
import { PicksBoard } from "@/components/PicksBoard";
import { CalibrationChart } from "@/components/CalibrationChart";

export function scoreboardMetadata(locale: Locale): Metadata {
  const text = scoreboardText(locale);
  return pageMeta(locale, text.metaTitle, text.description, scoreboardAlternates(locale));
}

const fixed = (x: number, digits: number, locale: Locale) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const gap = (x: number, locale: Locale) => `${x > 0.05 ? "+" : x < -0.05 ? "−" : ""}${fixed(Math.abs(x), 1, locale)}`;

function Calibration({ bins, locale }: { bins: Bin[]; locale: Locale }) {
  const text = scoreboardText(locale);
  return (
    <>
                {bins.length >= 2 && <CalibrationChart bins={bins} labels={{ said: text.said, happened: text.happened, perfect: text.perfect, point: text.point }} />}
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
                    {bins.map((b) => (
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
  );
}

export async function ScoreboardView({ locale }: { locale: Locale }) {
  const text = scoreboardText(locale);
  // Kiểm lại, hiệu chuẩn và kết quả bất ngờ tính gộp mọi giải; điểm kỳ vọng thì theo từng giải.
  const leagues = await getLeagues();
  const [answers, totals, groups, locked, others, perLeague] = await Promise.all([getAnswers(), getScoreTotals(), getScoreGroups(), getLockedCalibration(), getSportLeagues(), Promise.all(leagues.map((l) => getExpectations(l.season_id)))]);
  const split = breakdown(groups, "model");
  const lockedCalibration = lockedBins(locked.bins, "model");
  const duel = duelVerdict(locked.duel);
  const sports = sportScores(others);
  const leagueName = (key: string) => LEAGUES.find((l) => l.key === key)?.name[locale] ?? (key === "champions-league" ? CUP_NAME : key);
  const weekOf = (day: string) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "short" }).format(new Date(day));
  const matches = leagues.flatMap((l) => l.matches);
  const expectations = perLeague.flat();
  const retro = retroScore(matches, expectations);
  const health = modelHealth(matches, expectations, new Date());
  const surprises = retro ? upsets(matches, expectations) : [];
  const byLeague = leagues.map((league, k) => ({ league, score: retroScore(league.matches, perLeague[k]!), luck: luckTable(league.matches, perLeague[k]!) })).filter((x) => x.score);
  const team = (id: number) => leagues.flatMap((l) => l.teams).find((t) => t.id === id)!;
  const shown = totals.filter((t): t is typeof t & { source: "model" | "mystic" } => t.source === "model" || t.source === "mystic");
  const scored = Math.max(0, ...shown.map((t) => t.scored));
  return (
    <article>
      <Crumbs locale={locale} trail={[{ name: text.title, path: scoreboardPath(locale) }]} />
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 max-w-3xl text-lg">{text.intro}</p>

      <section aria-labelledby="da-khoa" className="mt-10">
        <h2 id="da-khoa" className="text-xl font-bold">
          {text.officialTitle}
        </h2>
        <p className="mt-2 max-w-3xl">
          {text.officialIntro} <Link href={correctionsPath(locale)} className="underline">{correctionsText(locale).title}</Link>
        </p>
        {shown.length === 0 ? (
          <p className="mt-4 max-w-3xl border border-neutral-300 p-4">{text.officialEmpty}</p>
        ) : (
          <table className="mt-4 w-full max-w-3xl text-left tabular-nums">
            <thead className="border-b-2 border-neutral-900 text-sm">
              <tr>
                <th scope="col" className="py-2">{text.source}</th>
                <th scope="col" className="py-2 text-right">{text.scored}</th>
                <th scope="col" className="py-2 pl-3 text-right">{text.brier}</th>
                <th scope="col" className="py-2 pl-3 text-right">{text.hitRate}</th>
              </tr>
            </thead>
            <tbody>
              {shown.flatMap((t) => [
                { key: t.source, name: text.sources[t.source], part: false, ...t },
                ...cupSplit(groups, t.source).map((c) => ({ ...c, key: `${t.source}-${c.key}`, name: c.key === "cup" ? CUP_NAME : text.domestic, part: true })),
              ]).map((r) => (
                <tr key={r.key} className={`border-b border-neutral-200 ${r.part ? "text-neutral-600" : ""}`}>
                  <th scope="row" className={`py-2 ${r.part ? "pl-4 font-normal" : "font-semibold"}`}>{r.name}</th>
                  <td className="py-2 text-right">{r.scored}</td>
                  <td className="py-2 text-right">{fixed(r.brier, 3, locale)}</td>
                  <td className="py-2 text-right">{r.scored >= HIT_RATE_MIN ? stakePercent(r.hit_rate) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {shown.length > 0 && scored < HIT_RATE_MIN && <p className="mt-3 max-w-3xl font-semibold">{text.few(scored, HIT_RATE_MIN)}</p>}
        {duel && (
          <div className="mt-8 max-w-3xl">
            <h3 className="font-bold">{text.duelTitle}</h3>
            <p className="mt-1">{text.duel(duel.matches, fixed(duel.brier_model, 3, locale), fixed(duel.brier_mystic, 3, locale), fixed(Math.abs(duel.model_better_by), 3, locale), fixed(duel.margin, 3, locale), duel.clear, duel.model_better_by > 0)}</p>
          </div>
        )}
        {lockedCalibration.length > 0 && (
          <div className="mt-8">
            <h3 className="font-bold">{text.lockedCalibration}</h3>
            <p className="mt-1 max-w-3xl text-sm text-neutral-600">{text.lockedCalibrationIntro}</p>
            <Calibration bins={lockedCalibration} locale={locale} />
          </div>
        )}
        {split && ([["theo-giai", text.byLeague, text.leagueCol, split.leagues, leagueName], ["theo-tuan", text.byWeek, text.weekCol, split.weeks, weekOf]] as const).map(([id, title, first, rows, name]) => (
          <div key={id} className="mt-8 max-w-3xl">
            <h3 id={id} className="font-bold">{title}</h3>
            <table aria-labelledby={id} className="mt-2 w-full text-left tabular-nums">
              <thead className="border-b border-neutral-300 text-sm text-neutral-600">
                <tr>
                  <th scope="col" className="py-2 pr-2 font-semibold">{first}</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">{text.matchesCol}</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Brier</th>
                  <th scope="col" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">{text.hitRate}</th>
                  <th scope="col" className="py-2 pl-2 text-right font-semibold">{text.vsEven}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.key} className="border-b border-neutral-200">
                    <th scope="row" className="py-2 font-semibold">{name(c.key)}</th>
                    <td className="px-2 py-2 text-right">{c.scored}</td>
                    {c.brier === null || c.hit_rate === null ? (
                      <td colSpan={3} className="py-2 text-right text-sm text-neutral-600">{text.notEnough(CELL_MIN)}</td>
                    ) : (
                      <>
                        <td className="px-2 py-2 text-right">{fixed(c.brier, 3, locale)}</td>
                        <td className="hidden px-2 py-2 text-right sm:table-cell">{stakePercent(c.hit_rate)}</td>
                        <td className={`py-2 text-right font-semibold ${c.brier < EVEN_BRIER ? "text-accent" : "text-neutral-600"}`}>{c.brier < EVEN_BRIER ? "−" : "+"}{fixed(Math.abs(c.brier - EVEN_BRIER), 3, locale)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {split && <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.breakdownNote}</p>}
        <p className="mt-3 max-w-3xl text-sm text-neutral-600">
          <Link href={glossaryPath(locale, termById("brier"))} className="underline">{text.brier}</Link>: {text.brierHelp}{" "}
          <a href={LEDGER_URL} rel="noreferrer" className="underline">{text.ledger}</a>
          {" · "}
          <Link href={methodPath(locale)} className="underline">{summaryText(locale).method}</Link>
        </p>
      </section>

      {sports.length > 0 && (
        <section aria-labelledby="mon-khac" className="mt-12">
          <h2 id="mon-khac" className="text-xl font-bold">{text.sports.title}</h2>
          <p className="mt-2 max-w-3xl">{text.sports.intro}</p>
          <div className="mt-4 grid max-w-5xl gap-x-10 gap-y-8 lg:grid-cols-2">
            {sports.map((s) => (
              <div key={s.sport}>
                <h3 className="font-bold"><Link href={sportPath(locale, s.sport as SportKey)} className="hover:underline">{sportInfo(s.sport)!.name[locale]}</Link></h3>
                {s.n >= HIT_RATE_MIN && <p className="mt-1 text-sm text-neutral-600">{text.sports.versus(fixed(s.brier, 3, locale), fixed(s.even, 3, locale))}</p>}
                <table className="mt-2 w-full text-left tabular-nums">
                  <thead className="border-b border-neutral-300 text-sm text-neutral-600">
                    <tr><th scope="col" className="py-2 pr-2 font-semibold">{text.sports.league}</th><th scope="col" className="px-2 py-2 text-right font-semibold">{text.matchesCol}</th><th scope="col" className="py-2 pl-2 text-right font-semibold">{text.sports.hits}</th></tr>
                  </thead>
                  <tbody>
                    {s.leagues.map((l) => (
                      <tr key={l.league.slug} className="border-b border-neutral-200">
                        <th scope="row" className="py-2 pr-2 font-semibold"><Link href={sportPath(locale, l.league.sport, l.league.slug)} className="hover:underline">{locale === "vi" ? l.league.name_vi : l.league.name_en}</Link></th>
                        <td className="px-2 py-2 text-right">{l.n}</td><td className="py-2 pl-2 text-right">{l.hit}</td>
                      </tr>
                    ))}
                  </tbody>
                  {s.leagues.length > 1 && (
                    <tfoot><tr className="font-bold"><th scope="row" className="py-2 pr-2">{text.sports.total}</th><td className="px-2 py-2 text-right">{s.n}</td><td className="py-2 pl-2 text-right">{s.hit}{s.n >= HIT_RATE_MIN && ` (${stakePercent(s.hit / s.n)})`}</td></tr></tfoot>
                  )}
                </table>
              </div>
            ))}
          </div>
          <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.sports.note}</p>
        </section>
      )}

      <PicksBoard answers={answers} locale={locale} />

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
            {health.state !== "few" && <p className="mt-2 max-w-3xl">{text.recent(Math.round(health.window_days / 7), health.count, fixed(health.brier, 3, locale), fixed(health.baseline, 3, locale), health.state === "watch")}</p>}
            <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.retroCaveat}</p>
            {byLeague.length > 1 && (
              <table className="mt-4 w-full max-w-3xl text-left tabular-nums">
                <thead className="border-b-2 border-neutral-900 text-sm">
                  <tr>
                    <th scope="col" className="py-2">{text.league}</th>
                    <th scope="col" className="py-2 text-right">{text.played}</th>
                    <th scope="col" className="py-2 text-right">{text.brier}</th>
                    <th scope="col" className="py-2 text-right">{text.baseline}</th>
                    <th scope="col" className="py-2 text-right">{text.hitRate}</th>
                  </tr>
                </thead>
                <tbody>
                  {byLeague.map(({ league, score }) => (
                    <tr key={league.key} className="border-b border-neutral-200">
                      <th scope="row" className="py-2 font-semibold">{leagueInfo(league.key).name[locale]}</th>
                      <td className="py-2 text-right">{score!.count}</td>
                      <td className="py-2 text-right">{fixed(score!.brier, 3, locale)}</td>
                      <td className="py-2 text-right">{fixed(score!.baseline, 3, locale)}</td>
                      <td className="py-2 text-right">{Math.round(score!.hit_rate * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {retro.bins.length > 0 && (
              <>
                <h3 className="mt-6 font-bold">{text.calibrationTitle}</h3>
                <p className="mt-1 max-w-3xl text-sm text-neutral-600">{text.calibrationIntro}</p>
                <Calibration bins={retro.bins} locale={locale} />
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

      {byLeague.length > 0 && (
        <section aria-labelledby="ky-vong" className="mt-12">
          <h2 id="ky-vong" className="text-xl font-bold">
            {text.luckTitle}
          </h2>
          <p className="mt-2 max-w-3xl">{text.luckIntro}</p>
          {byLeague.map(({ league, luck }) => (
          <div key={league.key}>
          {byLeague.length > 1 && <h3 className="mt-6 font-bold">{leagueInfo(league.key).name[locale]}</h3>}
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
          </div>
          ))}
          <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.luckNote}</p>
        </section>
      )}
    </article>
  );
}
