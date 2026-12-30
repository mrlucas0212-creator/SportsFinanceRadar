import type { Metadata } from "next";
import { ArticlesAbout } from "@/components/Articles";
import { crest } from "@/components/Crest";
import Link from "@/components/Link";
import { LiveAnnounce, LiveScore, LiveStatus } from "@/components/Live";
import { ByKickoff, LocalTime } from "@/components/LocalTime";
import { MatchCentre } from "@/components/MatchCentre";
import { DataTable, Layer, Meetings, Model, Recent } from "@/components/MatchParts";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { ShareButton } from "@/components/ShareButton";
import { Timeline } from "@/components/Timeline";
import { chanceRows, cupMatchText, lastOuting } from "@/lib/cup-match";
import { chance, CUP_NAME, CUP_PATH, cupRound, isLeaguePhase } from "@/lib/cup-view";
import { getHomeLeagues, getMatchDetail, getMatchModel, getMoments, getPredictions, getSeasonForecast, type CupLeague } from "@/lib/football";
import { footballText } from "@/lib/football-text";
import { alternatesOf, teamPath, type Team } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { verdict } from "@/lib/index-trend";
import { leagueInfo } from "@/lib/leagues";
import { matchStory, storyLabels } from "@/lib/match-story";
import { matchText } from "@/lib/match-text";
import { before, brier, matchPath, meetings, outcomeOf, shareOf, sideSummary } from "@/lib/match-view";
import { breadcrumbLd } from "@/lib/schema";
import { SEARCH_TEXT } from "@/lib/search";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { social } from "@/lib/social";

function pick(locale: Locale, cup: CupLeague, slug: string) {
  const match = cup.matches.find((m) => (locale === "vi" ? m.slug_vi : m.slug_en) === slug)!;
  const team = (id: number) => cup.teams.find((t) => t.id === id)!;
  return { match, home: team(match.home_team_id), away: team(match.away_team_id) };
}

export function cupMatchMetadata(locale: Locale, cup: CupLeague, slug: string): Metadata {
  const { match, home, away } = pick(locale, cup, slug);
  const date = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: locale === "vi" ? "Asia/Ho_Chi_Minh" : "UTC", dateStyle: "long" }).format(new Date(match.kickoff_at));
  const page = { title: `${matchText(locale).title({ home: home.name, away: away.name })}, ${CUP_NAME}`, description: cupMatchText(locale).description(home.name, away.name, date, cupRound(locale, match)), path: matchPath(locale, match) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, (l) => matchPath(l, match)), ...social(locale, page, { match: match.id, league: "champions-league" }) };
}

/** Trang một trận Champions League: lớp Số liệu (cúp và giải quốc nội) và lớp Radar AI. Trận cúp không có bài đọc ngày nên không có lớp Huyền học. */
export async function CupMatchView({ locale, cup, slug }: { locale: Locale; cup: CupLeague; slug: string }) {
  const { match, home, away } = pick(locale, cup, slug);
  const text = matchText(locale), words = cupMatchText(locale), football = footballText(locale);
  const round = cupRound(locale, match), phase = isLeaguePhase(match), outcome = outcomeOf(match), open = match.status === "scheduled";
  const others = cup.matches.filter((m) => m.round === match.round && m.id !== match.id).toSorted((a, b) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id);
  const model = await getMatchModel();
  const tested = model?.backtest?.cup ?? null;
  const [predictions, leagues, moments, detail, season] = await Promise.all([
    getPredictions([match.id, ...others.map((m) => m.id)]), getHomeLeagues(home.id, away.id), getMoments(match), getMatchDetail(match), tested && open ? getSeasonForecast(cup.season_id) : null,
  ]);
  const { model: forecast = null, replaced_at = null } = predictions.get(match.id) ?? {};
  const names = { home: home.short_name, away: away.short_name };
  const prior = before(cup.matches, match), table = prior.filter(isLeaguePhase);
  // Trận đấu loại: bảng phân hạng đã khép, kể thứ hạng ở đó như phong độ hiện tại thì sai.
  const side = (id: number, atHome: boolean) => { const s = sideSummary(cup.teams, phase ? table : prior, id, atHome, cup.tiebreakers); return phase ? s : { ...s, rank: null }; };
  const homeSide = side(home.id, true), awaySide = side(away.id, false);
  const story = matchStory(locale, {
    names, home: homeSide, away: awaySide, forecast, stake: null, topScore: forecast?.scoreline[0] ?? null,
    result: outcome ? { outcome, home_score: match.home_score!, away_score: match.away_score! } : null,
  });
  const domestic = [home, away].flatMap((team) => {
    const league = leagues.get(team.id);
    const row = league && sideSummary(league.teams, before(league.matches, match), team.id, true, league.tiebreakers);
    return league && row && row.rank !== null ? [words.standing(team.short_name, leagueInfo(league.key).name[locale], row.rank, row.points, row.played)] : [];
  });
  // Đội mà trang không theo dõi giải quốc nội: không biết trận liền trước thật, nên không nói số ngày nghỉ.
  const rests = [home, away].flatMap((team) => {
    const league = leagues.get(team.id);
    const outing = league && lastOuting([{ competition: CUP_NAME, matches: cup.matches }, { competition: leagueInfo(league.key).name[locale], matches: league.matches }], team.id, match);
    return outing ? [words.outing(team.short_name, outing)] : [];
  });
  const chances = season ? chanceRows(match, season.teams) : [];
  const teamName = (t: Team) => (leagues.has(t.id) ? <Link href={teamPath(locale, t.slug)} className="hover:underline">{t.name}</Link> : t.name);
  const status = match.status === "finished" ? text.status.finished : match.status === "postponed" ? text.status.postponed : match.status === "cancelled" ? text.status.cancelled : open ? null : text.status.live;
  const live = { id: match.id, iso: match.kickoff_at, confirmed: match.kickoff_confirmed, done: match.status === "finished" };
  const score = match.home_score !== null && match.away_score !== null ? [match.home_score, match.away_score] as [number, number] : null;
  // Chung kết đá trên sân trung lập: sân của đội ghi trước không phải nơi đá.
  const venue = match.round === "final" ? null : home.venue;
  const title = text.title({ home: home.name, away: away.name });
  const sportsTeam = (t: Team) => ({ "@type": "SportsTeam", name: t.name, ...(leagues.has(t.id) && { url: `${SITE_URL}${teamPath(locale, t.slug)}` }) });
  const event = {
    "@context": "https://schema.org", "@type": "SportsEvent", name: title, startDate: match.kickoff_confirmed ? match.kickoff_at : match.kickoff_at.slice(0, 10), url: `${SITE_URL}${matchPath(locale, match)}`,
    eventStatus: `https://schema.org/${match.status === "postponed" ? "EventPostponed" : match.status === "cancelled" ? "EventCancelled" : "EventScheduled"}`,
    sport: "Soccer", homeTeam: sportsTeam(home), awayTeam: sportsTeam(away), ...(venue && { location: { "@type": "StadiumOrArena", name: venue.name } }),
    superEvent: { "@type": "SportsEvent", name: CUP_NAME, url: `${SITE_URL}${CUP_PATH(locale)}` },
  };
  const crumbs = { "@context": "https://schema.org", ...breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, [{ name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, { name: CUP_NAME, path: CUP_PATH(locale) }, { name: title, path: matchPath(locale, match) }]) };

  return (
    <article>
      {[event, crumbs].map((ld) => <script key={ld === event ? "event" : "crumbs"} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />)}
      <p className="text-sm">
        <Link href={CUP_PATH(locale)} className="font-semibold hover:underline">{CUP_NAME}</Link>
        {round && <> · {round}</>}
      </p>
      <h1 className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 text-2xl font-bold sm:text-4xl">
        <span className="text-right">{teamName(home)}</span>
        <span className="tabular-nums"><LiveScore {...live}>{score ? `${score[0]}–${score[1]}` : "–"}</LiveScore></span>
        <span>{teamName(away)}</span>
      </h1>
      <p className="mt-3 text-center text-neutral-600">
        <LiveStatus {...live} locale={locale}>
          {status && <span className="font-semibold text-neutral-900">{status} · </span>}
          {open && <ByKickoff iso={match.kickoff_at} confirmed={match.kickoff_confirmed} before={null} after={<span className="font-semibold text-neutral-900">{text.status.awaiting} · </span>} />}
        </LiveStatus>
        <LiveAnnounce {...live} locale={locale} />
        <LocalTime iso={match.kickoff_at} confirmed={match.kickoff_confirmed} locale={locale} />
      </p>
      {venue && <p className="mt-1 text-center text-sm text-neutral-600">{football.homeGround(home.short_name, venue.name)}</p>}
      {forecast && (
        <a href="#mo-hinh" className="mx-auto mt-5 block max-w-md rounded-xl border border-neutral-200 p-3 hover:border-accent">
          <span className="text-xs font-bold tracking-wide text-accent uppercase">{text.layers.model}</span>
          <ProbabilityBar p={forecast} names={names} locale={locale} />
        </a>
      )}
      <p className="mt-3 text-center"><ShareButton locale={locale} title={title} /></p>

      <MatchCentre {...live} locale={locale} saved={detail} score={score} home={{ name: home.short_name, crest: crest(home, "lg") }} away={{ name: away.short_name, crest: crest(away, "lg") }}>
        <Timeline {...live} locale={locale} saved={moments} home={{ name: home.short_name, crest: crest(home, "sm") }} away={{ name: away.short_name, crest: crest(away, "sm") }} />
      </MatchCentre>

      {story.length > 0 && (
        <section aria-labelledby="tom-tat" className="mx-auto mt-8 max-w-3xl border-l-4 border-neutral-900 pl-4">
          <h2 id="tom-tat" className="scroll-mt-14 text-sm font-bold uppercase">{storyLabels(locale).label}</h2>
          <p className="mt-2 text-lg">{story.join(" ")}</p>
          <p className="mt-2 text-sm text-neutral-600">{storyLabels(locale).note}</p>
        </section>
      )}

      <Layer id="so-lieu" title={text.layers.data}>
        {homeSide.played + awaySide.played === 0 ? <p className="mt-2">{words.first}</p> : (
          <>
            <p className="mt-2 max-w-3xl text-sm text-neutral-600">{phase ? words.phaseNote : text.dataNote}</p>
            <DataTable home={homeSide} away={awaySide} rest={{ home: null, away: null }} names={names} locale={locale} power={null} showRank={phase} />
          </>
        )}
        {domestic.length > 0 && <Lines title={words.domestic(open)} lines={domestic} />}
        {rests.length > 0 && <Lines title={words.rest} lines={rests} note={words.restNote} />}
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <Recent team={home} prior={prior} teams={cup.teams} locale={locale} />
          <Recent team={away} prior={prior} teams={cup.teams} locale={locale} />
        </div>
        <Meetings matches={meetings(prior, home.id, away.id)} teams={cup.teams} locale={locale} />
        <ArticlesAbout locale={locale} about={{ match_id: match.id }} />
      </Layer>

      <Layer id="mo-hinh" title={text.layers.model}>
        {replaced_at && <p className="mt-4 max-w-3xl border-l-4 border-neutral-300 pl-3 text-sm">{text.replaced(<LocalTime iso={replaced_at} confirmed locale={locale} />)}</p>}
        {forecast ? <Model forecast={forecast} names={names} locale={locale} trust={tested && words.trust(tested)} track={null} />
          : <p className="mt-4">{!tested ? words.noModel : open ? <ByKickoff iso={match.kickoff_at} confirmed={match.kickoff_confirmed} before={text.modelPending} after={text.modelMissed} /> : text.modelMissed}</p>}
        {season && chances.length > 0 && (
          <div className="mt-8 max-w-2xl">
            <h3 id="con-gi" className="font-bold">{words.chances}</h3>
            <table aria-labelledby="con-gi" className="mt-2 w-full tabular-nums">
              <thead className="border-b-2 border-neutral-900 text-sm">
                <tr>
                  <th scope="col" className="py-2 text-left">{words.milestone}</th>
                  <th scope="col" className="w-24 px-2 text-right sm:w-40">{names.home}</th>
                  <th scope="col" className="w-24 pl-2 text-right sm:w-40">{names.away}</th>
                </tr>
              </thead>
              <tbody>
                {chances.map((r) => (
                  <tr key={r.key} className="border-b border-neutral-200">
                    <th scope="row" className="py-2 text-left font-normal">{words.chanceKeys[r.key]}</th>
                    <td className="px-2 text-right font-semibold">{chance(r.home)}</td>
                    <td className="pl-2 text-right font-semibold">{chance(r.away)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-sm text-neutral-600">{words.chanceNote(new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "long", year: "numeric" }).format(new Date(season.as_of)))}</p>
          </div>
        )}
      </Layer>

      {outcome && forecast && (
        <Layer id="cham-diem" title={text.layers.scoring}>
          <p className="mt-3 max-w-2xl">{verdict(locale, forecast, outcome)}</p>
          <p className="mt-2 max-w-2xl tabular-nums">
            {text.scoringColumns.gave(text.result(outcome, names))}: <strong>{Math.round(shareOf(forecast, outcome) * 100)}%</strong> · {text.scoringColumns.brier}: <strong>{brier(forecast, outcome).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          </p>
          <p className="mt-3 max-w-2xl text-sm text-neutral-600">{text.scoringNote}</p>
        </Layer>
      )}

      {others.length > 0 && round && (
        <section aria-labelledby="cung-vong" className="mt-12 border-t border-neutral-200 pt-6">
          <h2 id="cung-vong" className="text-xl font-bold">{words.others(round)}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((m) => {
              const short = (id: number) => cup.teams.find((t) => t.id === id)!.short_name;
              return (
                <li key={m.id}>
                  <Link href={matchPath(locale, m)} className="block h-full rounded-lg border border-neutral-200 px-3 py-2 hover:border-accent">
                    <span className="block font-semibold">{short(m.home_team_id)} {m.home_score !== null ? `${m.home_score}–${m.away_score}` : "–"} {short(m.away_team_id)}</span>
                    <span className="block text-sm text-neutral-600"><LocalTime iso={m.kickoff_at} confirmed={m.kickoff_confirmed} locale={locale} time={m.status !== "finished"} /></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="mt-4"><Link href={CUP_PATH(locale)} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{words.all} →</Link></p>

      <p className="mt-8 text-sm text-neutral-600">{text.notAdvice}</p>
      <p className="mt-1 text-sm text-neutral-600">{cup.attribution}</p>
    </article>
  );
}

function Lines({ title, lines, note }: { title: string; lines: string[]; note?: string }) {
  return (
    <>
      <h3 className="mt-8 font-bold">{title}</h3>
      <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{lines.map((line) => <li key={line}>{line}</li>)}</ul>
      {note && <p className="mt-2 max-w-3xl text-sm text-neutral-600">{note}</p>}
    </>
  );
}
