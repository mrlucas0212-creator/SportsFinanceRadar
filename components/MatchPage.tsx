import { ProbabilityBar } from "@/components/ProbabilityBar";
import { ScenarioBars } from "@/components/ScenarioBars";
import { scenarioRows, scenarios, SCENARIO_TITLE, scoreGrid } from "@/lib/score-grid";
import type { Metadata } from "next";
import { PageJump } from "@/components/PageJump";
import Link from "@/components/Link";
import { getKnowledge } from "@/lib/kb";
import { KB_TEXT, kbPath, readingFor } from "@/lib/kb-view";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Form, Notes } from "@/components/Football";
import { methodPath, methodText } from "@/lib/method-text";
import { ByKickoff, LocalTime } from "@/components/LocalTime";
import { MatchStakes } from "@/components/Stakes";
import { athletePath, athleteText } from "@/lib/athlete-text";
import { leagueInfo, isFeatured } from "@/lib/leagues";
import { getLeagueOfMatch, getLeagues, getMatchModel, getMatchStakes, getPastMeetings, getExpectations, getMatchDetail, getMoments, getPredictions, getRatings, type ModelPrediction, type MysticPrediction, getFavourites } from "@/lib/football";
import { footballText } from "@/lib/football-text";
import { alternatesOf, leaguePath, schedule, teamPath, type Match, type Team } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchPreview, previewTime, previewWords } from "@/lib/match-preview";
import { matchStory, storyLabels, type StoryFacts } from "@/lib/match-story";
import { matchText, oneDecimal } from "@/lib/match-text";
import { stakeLines } from "@/lib/stakes-view";
import { compareSides, recentMatches, type CompareRow } from "@/lib/match-compare";
import { strengthPoints, type StrengthPoint } from "@/lib/table-view";
import { before, brier, matchPath, meetings, outcomeOf, pastSummary, percents, rangeRows, restDays, shareOf, sideSummary, type PastSummary, type Shares, type Side } from "@/lib/match-view";
import { FIXTURES_TEXT, fixturesPath, roundId } from "@/lib/season-fixtures";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { breadcrumbLd } from "@/lib/schema";
import { SEARCH_TEXT } from "@/lib/search";
import { social } from "@/lib/social";
import { crest } from "@/components/Crest";
import { MatchCentre } from "@/components/MatchCentre";
import { Timeline } from "@/components/Timeline";
import { DETAIL_TEXT } from "@/lib/match-detail";
import { buildTimeline, TIMELINE_TEXT } from "@/lib/timeline";
import { LiveAnnounce, LiveScore, LiveStatus } from "@/components/Live";
import { ShareButton } from "@/components/ShareButton";
import { YourPick } from "@/components/YourPick";
import { modelPick } from "@/lib/picks";
import { ArticlesAbout } from "@/components/Articles";
import { trackRecord, type Track } from "@/lib/scoreboard-view";
import { currentRuns, RUN_TITLE, runText } from "@/lib/streaks";
import { H2H_TITLE, h2hFacts, h2hText } from "@/lib/h2h-facts";
import { IndexTrend } from "@/components/IndexTrend";
import { CONTEXT_TEXT, luckLine, recentLoad, scheduleLines, shortRestRecord } from "@/lib/match-context";
import { luckTable } from "@/lib/scoreboard-view";
import { afterLine, aroundMatch, trendLine, trendSeries, TREND_TEXT, verdict } from "@/lib/index-trend";

type Names = { home: string; away: string };

async function find(locale: Locale, slug: string) {
  const league = await getLeagueOfMatch(locale, slug);
  const match = league?.matches.find((m) => (locale === "vi" ? m.slug_vi : m.slug_en) === slug);
  if (!league || !match) notFound();
  const team = (id: number) => league.teams.find((t) => t.id === id)!;
  return { league, match, home: team(match.home_team_id), away: team(match.away_team_id) };
}

/** Dựng sẵn các trận quanh hôm nay; trận khác dựng khi có người mở. */
export async function matchSlugs(locale: Locale) {
  return (await getLeagues()).flatMap((league) => {
    const { upcoming, results } = schedule(league.matches);
    return [...upcoming.slice(0, 10), ...results.slice(0, 10)].map((m) => ({ locale, slug: locale === "vi" ? m.slug_vi : m.slug_en }));
  });
}

export async function matchMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { league, match, home, away } = await find(locale, slug);
  const text = matchText(locale);
  const names = { home: home.name, away: away.name };
  // Trang tiếng Việt hiện giờ Việt Nam, nên ngày trong mô tả cũng theo giờ Việt Nam.
  const date = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: locale === "vi" ? "Asia/Ho_Chi_Minh" : "UTC", dateStyle: "long" }).format(new Date(match.kickoff_at));
  const page = { title: text.title(names), description: text.description(names, date), path: matchPath(locale, match) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, (l) => matchPath(l, match)), ...social(locale, page, { match: match.id, league: league.key }) };
}

export async function MatchView({ locale, slug }: { locale: Locale; slug: string }) {
  const { league, match, home, away } = await find(locale, slug);
  const text = matchText(locale);
  const football = footballText(locale);
  // Các trận khác cùng vòng: người đọc xong trận này có chỗ đi tiếp, kèm lựa chọn hàng đầu của mô hình.
  const sameRound = match.round === null ? [] : league.matches.filter((m) => m.round === match.round && m.id !== match.id).toSorted((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
  const seasonStart = league.matches.map((m) => m.kickoff_at).sort()[0];
  const [predictions, model, worth, pastRows, ratingRows, expectations, moments, detail] = await Promise.all([
    getPredictions([match.id, ...sameRound.map((m) => m.id)]), getMatchModel(), getMatchStakes([match.id]), getPastMeetings(home.id, away.id),
    getRatings([home.id, away.id], seasonStart && new Date(Date.parse(seasonStart) - 14 * 86_400_000).toISOString()),
    getExpectations(league.season_id), getMoments(match), getMatchDetail(match),
  ]);
  const trend = { home: trendSeries(ratingRows, home.id), away: trendSeries(ratingRows, away.id) };
  const trendText = TREND_TEXT[locale];
  const past = pastSummary(pastRows, home.id, away.id);
  const compared = compareSides(before(league.matches, match), home.id, away.id);
  const { model: forecast = null, mystic = null, replaced_at = null } = predictions.get(match.id) ?? {};
  const names = { home: home.short_name, away: away.short_name };
  const prior = before(league.matches, match);
  const outcome = outcomeOf(match);
  const trendLines = [trendLine(locale, home.short_name, trend.home), trendLine(locale, away.short_name, trend.away)].filter((l): l is string => l !== null);
  const moved = outcome ? ([[home.short_name, aroundMatch(trend.home, match.kickoff_at)], [away.short_name, aroundMatch(trend.away, match.kickoff_at)]] as const).flatMap(([name, move]) => (move ? [afterLine(locale, name, move)] : [])) : [];
  const runs = [...runText(locale, home.short_name, currentRuns(prior, home.id)), ...runText(locale, away.short_name, currentRuns(prior, away.id))];
  const context = CONTEXT_TEXT[locale];
  const scheduleNotes = [home, away].flatMap((team) => scheduleLines(locale, team.short_name, { rest: restDays(prior, team.id, match.kickoff_at), load: recentLoad(prior, team.id, match.kickoff_at), record: shortRestRecord(prior, team.id) }));
  const luck = luckTable(prior, expectations);
  const luckNotes = [home, away].map((team) => luckLine(locale, team.short_name, luck.find((r) => r.team_id === team.id))).filter((l): l is string => l !== null);
  // Đọc thêm: các mục Kiến thức giải thích đúng những điều trang này đang nói tới. Điều riêng của trận (lịch dày, may rủi) đứng trước, nền chung đứng sau.
  const reading = readingFor(
    await getKnowledge(locale),
    [...(scheduleNotes.length > 0 ? ["ngày nghỉ"] : []), ...(luckNotes.length > 0 ? ["may rủi"] : []), ...(forecast && forecast.p_draw >= Math.max(forecast.p_home, forecast.p_away) - 0.05 ? ["hoà"] : [])],
    [...(forecast ? ["hiệu chuẩn", "Brier"] : []), "sân nhà", "phong độ", "tấn công", "phòng ngự"], locale, match.id, 3, ["sân trung lập"],
  );
  const homeSide = sideSummary(league.teams, prior, home.id, true, league.tiebreakers);
  const awaySide = sideSummary(league.teams, prior, away.id, false, league.tiebreakers);
  const topStake = stakeLines(worth.stakes.get(match.id) ?? [], home.id)[0];
  const strength = strengthPoints(league.teams, prior);
  const power = strength && { home: strength.points.find((p) => p.team_id === home.id)!, away: strength.points.find((p) => p.team_id === away.id)!, size: strength.points.length };
  const facts: StoryFacts = {
    names, home: homeSide, away: awaySide, forecast,
    matchup: power && { home: { attack: power.home.attack_rank, defence: power.home.defence_rank }, away: { attack: power.away.attack_rank, defence: power.away.defence_rank }, size: power.size },
    topScore: forecast?.scoreline[0] ?? null,
    past: past && { meetings: past.rows.length, home_wins: past.home_wins, draws: past.draws, away_wins: past.away_wins, since: seasonLabel(past.first_year) },
    stake: topStake ? { team: topStake.team_id === home.id ? home.short_name : away.short_name, atHome: topStake.team_id === home.id, line: topStake } : null,
    result: outcome && match.home_score !== null && match.away_score !== null ? { outcome, home_score: match.home_score, away_score: match.away_score } : null,
  };
  const story = matchStory(locale, facts);
  const preview = previewTime(match) ? matchPreview(locale, facts, { schedule: scheduleNotes, runs, luck: luckNotes, pending: isFeatured(league.key) && match.status === "scheduled" }) : [];
  const status =
    match.status === "finished" ? text.status.finished
    : match.status === "postponed" ? text.status.postponed
    : match.status === "cancelled" ? text.status.cancelled
    : match.status === "scheduled" ? null : text.status.live;
  const live = { id: match.id, iso: match.kickoff_at, confirmed: match.kickoff_confirmed, done: match.status === "finished" };
  const event = {
    "@context": "https://schema.org", "@type": "SportsEvent", name: text.title({ home: home.name, away: away.name }), startDate: match.kickoff_confirmed ? match.kickoff_at : match.kickoff_at.slice(0, 10),
    url: `${SITE_URL}${matchPath(locale, match)}`,
    eventStatus: `https://schema.org/${match.status === "postponed" ? "EventPostponed" : match.status === "cancelled" ? "EventCancelled" : "EventScheduled"}`,
    sport: "Soccer",
    homeTeam: { "@type": "SportsTeam", name: home.name, url: `${SITE_URL}${teamPath(locale, home.slug)}` }, awayTeam: { "@type": "SportsTeam", name: away.name, url: `${SITE_URL}${teamPath(locale, away.slug)}` },
    ...(home.venue && { location: { "@type": "StadiumOrArena", name: home.venue.name } }),
    superEvent: { "@type": "SportsEvent", name: leagueInfo(league.key).name[locale], url: `${SITE_URL}${leaguePath(locale, league.key)}` },
  };
  const crumbs = { "@context": "https://schema.org", ...breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, [
    { name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, { name: leagueInfo(league.key).name[locale], path: leaguePath(locale, league.key) }, { name: text.title({ home: home.name, away: away.name }), path: matchPath(locale, match) },
  ]) };

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(event).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
      <p className="text-sm">
        <Link href={leaguePath(locale, league.key)} className="font-semibold hover:underline">
          {leagueInfo(league.key).name[locale]}
        </Link>
        {match.round && <> · {football.round(match.round)}</>}
      </p>
      <h1 className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 text-2xl font-bold sm:text-4xl">
        <Link href={teamPath(locale, home.slug)} className="text-right hover:underline">
          {home.name}
        </Link>
        <span className="tabular-nums"><LiveScore {...live}>{match.home_score !== null ? `${match.home_score}–${match.away_score}` : "–"}</LiveScore></span>
        <Link href={teamPath(locale, away.slug)} className="hover:underline">
          {away.name}
        </Link>
      </h1>
      <p className="mt-3 text-center text-neutral-600">
        <LiveStatus {...live} locale={locale}>
          {status && <span className="font-semibold text-neutral-900">{status} · </span>}
          {match.status === "scheduled" && <ByKickoff iso={match.kickoff_at} confirmed={match.kickoff_confirmed} before={null} after={<span className="font-semibold text-neutral-900">{text.status.awaiting} · </span>} />}
        </LiveStatus>
        <LiveAnnounce {...live} locale={locale} />
        <LocalTime iso={match.kickoff_at} confirmed={match.kickoff_confirmed} locale={locale} />
      </p>
      {home.venue && <p className="mt-1 text-center text-sm text-neutral-600">{footballText(locale).homeGround(home.short_name, home.venue.name)}</p>}
      {/* Xác suất của mô hình ngay đầu trang: đây là thứ người đọc tìm trước tiên. Trận đã đá vẫn hiện con số đã khoá trước trận, không tính lại. */}
      {forecast && (
        <a href="#mo-hinh" className="mx-auto mt-5 block max-w-md rounded-xl border border-neutral-200 p-3 hover:border-accent">
          <span className="text-xs font-bold tracking-wide text-accent uppercase">{text.layers.model}</span>
          <ProbabilityBar p={forecast} names={names} locale={locale} />
        </a>
      )}
      <p className="mt-3 text-center">
        <ShareButton locale={locale} title={text.title({ home: home.name, away: away.name })} />
      </p>

      {/* Có sự kiện từ nguồn phụ thì trung tâm trận đấu thay dòng thời gian tỉ số; chưa có thì dòng thời gian vẫn hiện như cũ. */}
      <MatchCentre {...live} locale={locale} saved={detail} score={match.home_score !== null && match.away_score !== null ? [match.home_score, match.away_score] : null}
        home={{ name: home.short_name, crest: crest(home, "lg") }} away={{ name: away.short_name, crest: crest(away, "lg") }}>
        <Timeline {...live} locale={locale} saved={moments} home={{ name: home.short_name, crest: crest(home, "sm") }} away={{ name: away.short_name, crest: crest(away, "sm") }} />
      </MatchCentre>

      <PageJump label={text.jump.label} items={[
              [detail !== null, "tran-dau", DETAIL_TEXT[locale].jump],
              [!detail?.events.length && buildTimeline(match.kickoff_at, moments, null) !== null, "dien-bien", TIMELINE_TEXT[locale].jump],
              [story.length > 0, "tom-tat", preview.length > 0 ? previewWords(locale).jump : text.jump.summary],
              [true, "so-lieu", text.layers.data],
              [compared.length > 0, "so-sanh", text.jump.compare],
              [past !== null, "doi-dau", text.jump.past],
              [true, "mo-hinh", text.layers.model],
              [true, "huyen-hoc", text.layers.mystic],
              [Boolean(outcome && (forecast || mystic)), "cham-diem", text.jump.scoring],
            ]} />

      {preview.length > 0 && (
        <section aria-labelledby="tom-tat" className="mx-auto mt-8 max-w-3xl">
          <h2 id="tom-tat" className="text-2xl font-bold">{previewWords(locale).title}</h2>
          {preview.map((b) => (
            <div key={b.title} className="mt-5 border-l-4 border-neutral-900 pl-4">
              <h3 className="font-bold">{b.title}</h3>
              <p className="mt-1 text-lg">{b.lines.join(" ")}</p>
            </div>
          ))}
          <p className="mt-4 text-sm text-neutral-600">{previewWords(locale).note}</p>
        </section>
      )}
      {preview.length === 0 && story.length > 0 && (
        <section aria-labelledby="tom-tat" className="mx-auto mt-8 max-w-3xl border-l-4 border-neutral-900 pl-4">
          <h2 id="tom-tat" className="scroll-mt-14 text-sm font-bold uppercase">
            {storyLabels(locale).label}
          </h2>
          <p className="mt-2 text-lg">{story.join(" ")}</p>
          <p className="mt-2 text-sm text-neutral-600">{storyLabels(locale).note}</p>
        </section>
      )}

      <Layer id="so-lieu" title={text.layers.data}>
        <p className="mt-2 text-sm text-neutral-600">{text.dataNote}</p>
        <DataTable home={homeSide} away={awaySide} rest={{ home: restDays(prior, home.id, match.kickoff_at), away: restDays(prior, away.id, match.kickoff_at) }} names={names} locale={locale} power={power} />
        {power && <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.strengthNote}</p>}
        <Compare rows={compared} names={names} locale={locale} />
        {runs.length > 0 && (
          <>
            <h3 className="mt-8 font-bold">{RUN_TITLE[locale]}</h3>
            <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{runs.map((line) => <li key={line}>{line}</li>)}</ul>
          </>
        )}
        {scheduleNotes.length > 0 && (
          <>
            <h3 className="mt-8 font-bold">{context.schedule}</h3>
            <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{scheduleNotes.map((line) => <li key={line}>{line}</li>)}</ul>
            <p className="mt-2 max-w-3xl text-sm text-neutral-600">{context.scheduleNote}</p>
          </>
        )}
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <Recent team={home} prior={prior} teams={league.teams} locale={locale} />
          <Recent team={away} prior={prior} teams={league.teams} locale={locale} />
        </div>
        <Meetings matches={meetings(prior, home.id, away.id)} teams={league.teams} locale={locale} />
        {past && <Past past={past} names={names} teams={league.teams} homeId={home.id} locale={locale} />}
        <ArticlesAbout locale={locale} about={{ match_id: match.id }} />
      </Layer>

      <Layer id="mo-hinh" title={text.layers.model}>
        {replaced_at && <p className="mt-4 max-w-3xl border-l-4 border-neutral-300 pl-3 text-sm">{text.replaced(<LocalTime iso={replaced_at} confirmed locale={locale} />)}</p>}
        {forecast ? (
          <Model forecast={forecast} names={names} locale={locale} trust={model?.backtest ? text.trust(model.backtest) : null} track={trackRecord(await getFavourites(), Math.max(forecast.p_home, forecast.p_draw, forecast.p_away))} />
        ) : (
          <p className="mt-4">{!isFeatured(league.key) ? text.dataOnly : match.status === "scheduled" ? <ByKickoff iso={match.kickoff_at} confirmed={match.kickoff_confirmed} before={text.modelPending} after={text.modelMissed} /> : text.modelMissed}</p>
        )}
        {match.status !== "postponed" && match.status !== "cancelled" && (
          <YourPick matchId={match.id} kickoff={match.kickoff_at} confirmed={match.kickoff_confirmed} names={names} outcome={outcome} model={modelPick(forecast)} locale={locale} />
        )}
        <MatchStakes match={match} rows={worth.stakes.get(match.id) ?? []} iterations={worth.iterations} teams={league.teams} locale={locale} />
        {luckNotes.length > 0 && (
          <div className="mt-8">
            <h3 className="font-bold">{context.luck}</h3>
            <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{luckNotes.map((line) => <li key={line}>{line}</li>)}</ul>
            <p className="mt-2 max-w-3xl text-sm text-neutral-600">{context.luckNote}</p>
          </div>
        )}
        {trend.home.length >= 2 && trend.away.length >= 2 && (
          <div className="mt-8">
            <h3 className="font-bold">{trendText.title}</h3>
            <IndexTrend home={{ name: home.short_name, points: trend.home }} away={{ name: away.short_name, points: trend.away }} kickoff={outcome ? Date.parse(match.kickoff_at) : null} labels={trendText} locale={locale} />
            {trendLines.length > 0 && <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{trendLines.map((line) => <li key={line}>{line}</li>)}</ul>}
            <p className="mt-2 max-w-3xl text-sm text-neutral-600">{trendText.note}</p>
            {moved.length > 0 && (
    <>
      <h3 className="mt-6 font-bold">{trendText.after}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 tabular-nums">{moved.map((line) => <li key={line}>{line}</li>)}</ul>
      <p className="mt-2 max-w-2xl text-sm text-neutral-600">{trendText.afterNote}</p>
    </>
  )}
          </div>
        )}
      </Layer>

      <Layer id="huyen-hoc" title={text.layers.mystic}>
        <p className="mt-3 bg-amber-100 px-3 py-2 text-sm">{text.mysticLabel}</p>
        {mystic ? <Mystic reading={mystic} names={names} locale={locale} /> : <p className="mt-4">{!isFeatured(league.key) ? text.dataOnly : match.status === "scheduled" ? <ByKickoff iso={match.kickoff_at} confirmed={match.kickoff_confirmed} before={text.mysticPending} after={text.mysticMissed} /> : text.mysticMissed}</p>}
      </Layer>

      {outcome && (forecast || mystic) && (
        <Layer id="cham-diem" title={text.layers.scoring}>
          {forecast && <p className="mt-3 max-w-2xl">{verdict(locale, forecast, outcome)}</p>}
          <table className="mt-4 w-full max-w-2xl tabular-nums">
            <thead className="border-b-2 border-neutral-900 text-left text-sm">
              <tr>
                <th scope="col" className="py-2">{text.scoringColumns.source}</th>
                <th scope="col" className="px-2 text-right">{text.scoringColumns.gave(text.result(outcome, names))}</th>
                <th scope="col" className="pl-2 text-right">{text.scoringColumns.brier}</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  [text.sources.model, forecast],
                  [text.sources.mystic, mystic],
                  [text.sources.baseline, mystic && { p_home: mystic.reasons.base.home, p_draw: mystic.reasons.base.draw, p_away: mystic.reasons.base.away }],
                ] as [string, Shares | null][]
              ).map(([label, p]) => p && (
                <tr key={label} className="border-b border-neutral-200">
                  <th scope="row" className="py-2 text-left font-semibold">{label}</th>
                  <td className="px-2 text-right">{Math.round(shareOf(p, outcome) * 100)}%</td>
                  <td className="pl-2 text-right">{brier(p, outcome).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 max-w-2xl text-sm text-neutral-600">{text.scoringNote}</p>
        </Layer>
      )}

      {reading.length > 0 && (
        <section aria-labelledby="doc-them" className="mt-12 max-w-3xl border-t border-neutral-200 pt-6">
          <h2 id="doc-them" className="text-xl font-bold">{KB_TEXT[locale].reading}</h2>
          <ul className="mt-3 space-y-3">
            {reading.map((e) => (
              <li key={e.slug}>
                <Link href={kbPath(locale, e.slug)} className="font-semibold underline-offset-4 hover:underline">{e.title}</Link>
                <span className="block text-sm text-neutral-600">{KB_TEXT[locale].kind[e.kind]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sameRound.length > 0 && (
        <section aria-labelledby="cung-vong" className="mt-12 border-t border-neutral-200 pt-6">
          <h2 id="cung-vong" className="text-xl font-bold">{trendText.round}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sameRound.map((m) => {
              const h = league.teams.find((t) => t.id === m.home_team_id), a = league.teams.find((t) => t.id === m.away_team_id);
              const f = predictions.get(m.id)?.model;
              const top = f && ([[h?.short_name, f.p_home], [football.result.draw.long, f.p_draw], [a?.short_name, f.p_away]] as [string | undefined, number][]).toSorted((x, y) => y[1] - x[1])[0];
              if (!h || !a) return null;
              return (
                <li key={m.id}>
                  <Link href={matchPath(locale, m)} className="block h-full rounded-lg border border-neutral-200 px-3 py-2 hover:border-accent">
                    <span className="block font-semibold">{h.short_name} {m.home_score !== null ? `${m.home_score}–${m.away_score}` : "–"} {a.short_name}</span>
                    <span className="block text-sm text-neutral-600">
                      <LocalTime iso={m.kickoff_at} confirmed={m.kickoff_confirmed} locale={locale} time={m.status !== "finished"} />
                      {top && top[0] && <> · {top[0]} {Math.round(top[1] * 100)}%</>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {sameRound.some((m) => predictions.get(m.id)?.model) && <p className="mt-2 text-sm text-neutral-600">{trendText.roundNote}</p>}
          {match.round !== null && <p className="mt-2"><Link href={`${fixturesPath(locale, league.key)}#${roundId(locale, match.round)}`} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{FIXTURES_TEXT[locale].moreRound(match.round)} →</Link></p>}
        </section>
      )}

      <p className="mt-12 text-sm text-neutral-600">{text.notAdvice}</p>
      <Notes league={league} locale={locale} className="mt-1" />
    </article>
  );
}

function Layer({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="scroll-mt-12 border-t-2 border-neutral-900 pt-3 text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function DataTable({ home, away, rest, names, locale, power }: { home: Side; away: Side; rest: { home: number | null; away: number | null }; names: Names; locale: Locale; power: { home: StrengthPoint; away: StrengthPoint; size: number } | null }) {
  const text = matchText(locale);
  const rows: [string, (s: Side, atHome: boolean) => ReactNode][] = [
    [text.rows.rank, (s) => s.rank ?? text.noRank],
    [text.rows.points, (s) => s.points],
    [text.rows.form, (s) => (s.form.length > 0 ? <Form form={s.form} locale={locale} /> : "–")],
    [text.rows.scored, (s) => text.perMatch(s.goals_for, s.played)],
    [text.rows.conceded, (s) => text.perMatch(s.goals_against, s.played)],
    ...(power ? ([
      [text.rows.attack, (_s, atHome) => { const p = atHome ? power.home : power.away; return text.strength(Math.round(p.attack * 100), p.attack_rank, power.size); }],
      [text.rows.defence, (_s, atHome) => { const p = atHome ? power.home : power.away; return text.strength(Math.round(p.concede * 100), p.defence_rank, power.size); }],
    ] satisfies [string, (s: Side, atHome: boolean) => ReactNode][]) : []),
  ];
  return (
    <table className="mt-4 w-full max-w-3xl">
      <thead className="border-b-2 border-neutral-900 text-sm">
        <tr>
          <td />
          <th scope="col" className="w-2/5 py-2 text-left">{names.home}</th>
          <th scope="col" className="w-2/5 py-2 text-left">{names.away}</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map(([label, cell]) => (
          <tr key={label} className="border-b border-neutral-200">
            <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-neutral-600">{label}</th>
            <td className="py-2 pr-3">{cell(home, true)}</td>
            <td className="py-2">{cell(away, false)}</td>
          </tr>
        ))}
        <tr className="border-b border-neutral-200">
          <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-neutral-600">
            {text.rows.homeRecord} / {text.rows.awayRecord.toLowerCase()}
          </th>
          <td className="py-2 pr-3">{text.record(home.venue)}</td>
          <td className="py-2">{text.record(away.venue)}</td>
        </tr>
        {rest.home !== null && rest.away !== null && (
          <tr className="border-b border-neutral-200">
            <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-neutral-600">{text.rows.rest}</th>
            <td className="py-2 pr-3">{text.days(rest.home)}</td>
            <td className="py-2">{text.days(rest.away)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function Meetings({ matches, teams, locale }: { matches: Match[]; teams: Team[]; locale: Locale }) {
  const text = matchText(locale);
  // Chưa gặp nhau mùa này thì không viết gì: phần đối đầu các mùa trước ở dưới đã nói đủ, một dòng "chưa gặp" đặt cạnh nó dễ bị hiểu là chưa từng gặp.
  if (matches.length === 0) return null;
  const name = (id: number) => teams.find((t) => t.id === id)!.short_name;
  return (
    <p className="mt-4">
      <span className="text-sm text-neutral-600">{text.meetings}: </span>
      {matches.map((m, i) => (
        <span key={m.id}>
          {i > 0 && "; "}
          <Link href={matchPath(locale, m)} className="font-semibold underline">
            {name(m.home_team_id)} {m.home_score}–{m.away_score} {name(m.away_team_id)}
          </Link>
        </span>
      ))}
    </p>
  );
}

/** So sánh hai đội bằng thanh đối xứng: chủ nhà mọc sang trái, khách mọc sang phải, số nằm ngoài thanh. Màu theo đội như thanh xác suất. */
function Compare({ rows, names, locale }: { rows: CompareRow[]; names: Names; locale: Locale }) {
  const text = matchText(locale).compare;
  if (rows.length === 0) return null;
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const show = (r: CompareRow, v: number) => (r.kind === "share" ? `${Math.round(v * 100)}%` : v.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const wins = (r: CompareRow, mine: number, other: number) => mine !== other && (r.better === "high" ? mine > other : mine < other);
  return (
    <section aria-labelledby="so-sanh" className="mt-8 max-w-3xl">
      <h3 id="so-sanh" className="scroll-mt-14 text-lg font-bold">{text.title}</h3>
      <p className="mt-3 flex justify-between text-sm font-semibold">
        <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-neutral-900" aria-hidden />{names.home}</span>
        <span className="flex items-center gap-2">{names.away}<span className="size-3 rounded-sm bg-data" aria-hidden /></span>
      </p>
      <ul className="mt-2">
        {rows.map((r) => {
          const max = Math.max(r.home, r.away, r.kind === "share" ? 0.1 : 0.5);
          return (
            <li key={r.key} className="border-b border-neutral-200 py-2" aria-label={text.read(text.rows[r.key], names.home, show(r, r.home), names.away, show(r, r.away))}>
              <p className="text-center text-sm text-neutral-600">
                {text.rows[r.key]}
                {r.better === "low" && <> ({text.lowBetter})</>}
              </p>
              <div className="mt-1 grid grid-cols-[3.25rem_1fr_1fr_3.25rem] items-center gap-x-1 tabular-nums" aria-hidden>
                <span className={wins(r, r.home, r.away) ? "font-bold" : ""}>{show(r, r.home)}</span>
                <span className="flex h-3 justify-end"><span className="rounded-l-sm bg-neutral-900" style={{ width: `${(r.home / max) * 100}%` }} /></span>
                <span className="flex h-3"><span className="rounded-r-sm bg-data" style={{ width: `${(r.away / max) * 100}%` }} /></span>
                <span className={`text-right ${wins(r, r.away, r.home) ? "font-bold" : ""}`}>{show(r, r.away)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}

/** Năm trận gần nhất của một đội: kết quả, ngày, sân, đối thủ, tỉ số nhìn từ phía đội. */
function Recent({ team, prior, teams, locale }: { team: Team; prior: Match[]; teams: Team[]; locale: Locale }) {
  const text = matchText(locale).recent;
  const rows = recentMatches(prior, team.id);
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="text-lg font-bold">{text.title(team.short_name)}</h3>
      <ul className="mt-2">
        {rows.map((r) => (
          <li key={r.match.id} className="flex items-center gap-3 border-b border-neutral-200 py-2">
            <Form form={[r.result]} locale={locale} />
            <span className="w-12 shrink-0 text-sm tabular-nums text-neutral-600">{new Date(r.match.kickoff_at).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", timeZone: "Asia/Ho_Chi_Minh" })}</span>
            <Link href={matchPath(locale, r.match)} className="min-w-0 flex-1 hover:underline">
              <span className="font-semibold tabular-nums">{r.goals_for}–{r.goals_against}</span> {teams.find((t) => t.id === r.opponent_id)?.short_name}
            </Link>
            <span className="shrink-0 text-sm text-neutral-600">{r.at_home ? text.home : text.away}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const seasonLabel = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, "0")}`;

/** Lịch sử đối đầu ở giải trong các mùa trước: một câu tổng, một câu riêng sân chủ nhà, rồi bảng từng trận. */
function Past({ past, names, teams, homeId, locale }: { past: PastSummary; names: Names; teams: Team[]; homeId: number; locale: Locale }) {
  const text = matchText(locale).past;
  const insights = h2hText(locale, h2hFacts(past.rows, homeId), names);
  const name = (id: number) => teams.find((t) => t.id === id)?.short_name ?? "";
  const row = (m: PastSummary["rows"][number]) => (
    <tr key={m.played_on} className="border-b border-neutral-200">
      <td className="py-2 pr-3 text-neutral-600">{seasonLabel(m.season_year)}</td>
      <td className="pr-3 text-neutral-600">{new Date(`${m.played_on}T12:00:00Z`).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" })}</td>
      <td>
        <span className={m.home_score > m.away_score ? "font-semibold" : ""}>{name(m.home_team_id)}</span> {m.home_score}–{m.away_score} <span className={m.away_score > m.home_score ? "font-semibold" : ""}>{name(m.away_team_id)}</span>
      </td>
    </tr>
  );
  const table = (rows: PastSummary["rows"], head: boolean) => (
    <table className="mt-3 w-full max-w-xl tabular-nums">
      <thead className={head ? "border-b-2 border-neutral-900 text-left text-sm" : "sr-only"}>
        <tr>
          <th scope="col" className="py-2 pr-3">{text.columns.season}</th>
          <th scope="col" className="pr-3">{text.columns.date}</th>
          <th scope="col">{text.columns.match}</th>
        </tr>
      </thead>
      <tbody>{rows.map(row)}</tbody>
    </table>
  );
  return (
    <section aria-labelledby="doi-dau" className="mt-8">
      <h3 id="doi-dau" className="scroll-mt-14 text-lg font-bold">{text.title(seasonLabel(past.first_year))}</h3>
      <p className="mt-2 max-w-3xl">
        {text.record(past.rows.length, names, past.home_wins, past.draws, past.away_wins, past.home_goals, past.away_goals)}
        {past.here.played >= 2 && past.here.played < past.rows.length && <> {text.here(names.home, past.here.played, past.here.won, past.here.drawn, past.here.lost)}</>}
      </p>
      {insights.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-bold uppercase">{H2H_TITLE[locale]}</h4>
          <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{insights.map((line) => <li key={line}>{line}</li>)}</ul>
        </>
      )}
      {table(past.rows.slice(0, 6), true)}
      {past.rows.length > 6 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm underline">{text.more(past.rows.length - 6)}</summary>
          {table(past.rows.slice(6), false)}
        </details>
      )}
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}

function Locked({ at, hash, locale }: { at: string; hash: string; locale: Locale }) {
  return <p className="mt-4 text-sm text-neutral-600">{matchText(locale).locked(<LocalTime iso={at} locale={locale} />, hash.slice(0, 12))}</p>;
}

/** Khoảng 90% của từng xác suất. Dự đoán khoá trước khi có phần này, và trận cúp liên giải, thì không có gì để hiện. */
function ModelRange({ forecast, names, locale }: { forecast: ModelPrediction; names: Names; locale: Locale }) {
  const rows = rangeRows(forecast), text = matchText(locale).range;
  if (!rows) return null;
  const label = { home: names.home, draw: matchText(locale).draw, away: names.away };
  return (
    <div className="mt-6 max-w-2xl">
      <h3 className="font-bold">{text.title}</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,8rem)_1fr_4.5rem] items-center gap-3">
            <span className="truncate text-neutral-600">{label[r.key]}</span>
            <span className="relative h-3 rounded bg-neutral-100" aria-hidden>
              <span className="absolute inset-y-0 rounded bg-accent opacity-30" style={{ left: `${r.low}%`, width: `${r.high - r.low}%` }} />
              <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 bg-neutral-900" style={{ left: `${r.p}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums">{r.low}–{r.high}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-neutral-600">{text.note}</p>
    </div>
  );
}

function Model({ forecast, names, locale, trust, track }: { forecast: ModelPrediction; names: Names; locale: Locale; trust: string | null; track: Track | null }) {
  const text = matchText(locale);
  const r = forecast.reasons;
  const scores = forecast.scoreline.map((s) => `${s.home}–${s.away} (${Math.round(s.p * 100)}%)`).join(", ");
  return (
    <>
      <div className="mt-4 max-w-2xl">
        <ProbabilityBar p={forecast} names={names} locale={locale} />
      </div>
      <ModelRange forecast={forecast} names={names} locale={locale} />
      <h3 className="mt-8 font-bold">{text.why}</h3>
      <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">
        <li>{text.reasonIndex(names, r.home, r.away)}</li>
        <li>{text.reasonGoals(names, oneDecimal(r.expected_goals.home, locale), oneDecimal(r.expected_goals.away, locale))}</li>
        <li>{text.reasonScores(scores)}</li>
        <li>{text.reasonHistory(r.history.seasons, r.history.matches)}</li>
      </ul>
      <ScoreGridView forecast={forecast} names={names} locale={locale} />
      {(trust || track) && <h3 className="mt-8 font-bold">{text.trustTitle}</h3>}
      {trust && (
        <p className="mt-2 max-w-3xl">
          {trust}{" "}
          <Link href={`${methodPath(locale)}#${methodText(locale).sections[2]!.id}`} className="underline">
            {methodText(locale).link}
          </Link>
        </p>
      )}
      {track && <p className="mt-2 max-w-3xl">{text.track(Math.round(track.from * 100), Math.round(track.to * 100), Math.round(track.hit_rate * 100), track.count)}</p>}
      <Locked at={forecast.locked_at} hash={forecast.content_hash} locale={locale} />
    </>
  );
}

/** Bảng tỉ số dạng ô màu: một sắc, đậm dần theo xác suất. Số nằm trong ô nên không cần đọc màu mới hiểu. */
function ScoreGridView({ forecast, names, locale }: { forecast: ModelPrediction; names: Names; locale: Locale }) {
  const text = matchText(locale).grid;
  const grid = scoreGrid({ p_draw: forecast.p_draw, expected: forecast.reasons.expected_goals, scoreline: forecast.scoreline });
  if (!grid) return null;
  // Kịch bản cộng trên bảng rộng hơn bảng vẽ ra, để phần "đội nào ghi trên 5 bàn" không bị bỏ sót.
  const wide = scoreGrid({ p_draw: forecast.p_draw, expected: forecast.reasons.expected_goals, scoreline: forecast.scoreline }, 8);
  const lines = wide ? scenarioRows(locale, scenarios(wide), names) : [];
  const top = grid.cells[grid.best.home]![grid.best.away]!;
  const pct = (v: number) => (v < 0.005 ? "<1" : String(Math.round(v * 100)));
  const goals = Array.from({ length: grid.max + 1 }, (_, i) => i);
  return (
    <div className="mt-8">
      <h3 className="font-bold">{text.title}</h3>
      <p className="mt-1 max-w-3xl text-sm text-neutral-600">{text.caption(names.home, names.away)}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="border-separate border-spacing-0.5 text-center tabular-nums">
          <thead>
            <tr>
              <td />
              <th scope="colgroup" colSpan={grid.max + 1} className="pb-1 text-left text-sm font-semibold">{names.away} →</th>
            </tr>
            <tr>
              <th scope="col" className="pr-2 text-left text-sm font-semibold">{names.home} ↓</th>
              {goals.map((a) => <th key={a} scope="col" className="w-11 pb-1 text-sm font-semibold sm:w-14">{a}</th>)}
            </tr>
          </thead>
          <tbody>
            {goals.map((h) => (
              <tr key={h}>
                <th scope="row" className="pr-2 text-right text-sm font-semibold">{h}</th>
                {goals.map((a) => {
                  const v = grid.cells[h]![a]!;
                  const strength = v / top;
                  // Hai đoạn thang: ô nhạt giữ chữ đen, ô đậm giữ chữ trắng, không có ô xám vừa làm chữ khó đọc.
                  const best = h === grid.best.home && a === grid.best.away;
                  return (
                    <td key={a} title={text.cell(names.home, h, names.away, a, `${pct(v)}%`)}
                      className={`h-10 w-11 rounded-sm text-sm sm:h-11 sm:w-14 ${strength >= 0.6 ? "text-white" : "text-neutral-900"} ${best ? "font-bold outline outline-2 outline-offset-1 outline-neutral-900" : ""}`}
                      style={{ backgroundColor: `color-mix(in srgb, var(--color-neutral-900) ${((strength >= 0.6 ? 0.6 + 0.36 * strength : 0.04 + 0.65 * strength) * 100).toFixed(1)}%, transparent)` }}>
                      {pct(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note(grid.beyond < 0.005 ? (locale === "vi" ? "dưới 1%" : "under 1%") : `${Math.round(grid.beyond * 100)}%`)}</p>
      {lines.length > 0 && (
        <>
          <h4 className="mt-5 text-sm font-bold uppercase">{SCENARIO_TITLE[locale]}</h4>
          <ScenarioBars rows={lines} />
        </>
      )}
    </div>
  );
}

function Mystic({ reading, names, locale }: { reading: MysticPrediction; names: Names; locale: Locale }) {
  const text = matchText(locale);
  const r = reading.reasons;
  const dayName = athleteText(locale).dayName(r.day.stem, r.day.branch, r.day.branch_index);
  const people = (list: { slug: string; name: string }[]) =>
    list.length === 0 ? "–" : list.map((p, i) => (
      <span key={p.slug}>
        {i > 0 && ", "}
        <Link href={athletePath(locale, p.slug)} className="underline">
          {p.name}
        </Link>
      </span>
    ));
  return (
    <>
      <p className="mt-4">{text.matchDay(dayName, r.zone.replaceAll("_", " "))}</p>
      <div className="mt-4 grid gap-8 sm:grid-cols-2">
        {([["home", names.home], ["away", names.away]] as const).map(([side, name]) => (
          <div key={side}>
            <h3 className="font-bold">{name}</h3>
            <p className="text-sm text-neutral-600">{text.teamReading(r[side].harmony.length, r[side].clash.length, r[side].counted)}</p>
            <dl className="mt-2 space-y-2 text-sm">
              <div>
                <dt className="font-semibold">{text.harmony}</dt>
                <dd>{people(r[side].harmony)}</dd>
              </div>
              <div>
                <dt className="font-semibold">{text.clash}</dt>
                <dd>{people(r[side].clash)}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
      <p className="mt-6 font-semibold">{text.lean(r.lean === 0 ? null : r.lean > 0 ? names.home : names.away)}</p>
      <div className="mt-3 max-w-2xl">
        <ProbabilityBar p={reading} names={names} locale={locale} tone="mystic" />
      </div>
      <p className="mt-4 max-w-3xl text-sm text-neutral-600">{text.conversion(percents([r.base.home, r.base.draw, r.base.away]))}</p>
      <Locked at={reading.locked_at} hash={reading.content_hash} locale={locale} />
    </>
  );
}
