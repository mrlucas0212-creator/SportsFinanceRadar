import { ProbabilityBar } from "@/components/ProbabilityBar";
import type { Metadata } from "next";
import { PageJump } from "@/components/PageJump";
import Link from "@/components/Link";
import { getKnowledge } from "@/lib/kb";
import { KB_TEXT, kbPath, readingFor } from "@/lib/kb-view";
import { notFound } from "next/navigation";
import { Notes } from "@/components/Football";
import { ByKickoff, LocalTime } from "@/components/LocalTime";
import { MatchStakes } from "@/components/Stakes";
import { leagueInfo, isFeatured } from "@/lib/leagues";
import { getChampionsLeague, getCupOfMatch, getLeagueOfMatch, getLeagues, getMatchModel, getMatchStakes, getPastMeetings, getExpectations, getMatchDetail, getMoments, getPredictions, getRatings, getFavourites } from "@/lib/football";
import { footballText } from "@/lib/football-text";
import { alternatesOf, leaguePath, schedule, teamPath } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchPreview, previewTime, previewWords } from "@/lib/match-preview";
import { matchStory, storyLabels, type StoryFacts } from "@/lib/match-story";
import { matchText } from "@/lib/match-text";
import { stakeLines } from "@/lib/stakes-view";
import { compareSides } from "@/lib/match-compare";
import { strengthPoints } from "@/lib/table-view";
import { before, brier, matchPath, meetings, outcomeOf, pastSummary, restDays, shareOf, sideSummary, type Shares } from "@/lib/match-view";
import { FIXTURES_TEXT, fixturesPath, roundId } from "@/lib/season-fixtures";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { breadcrumbLd } from "@/lib/schema";
import { SEARCH_TEXT } from "@/lib/search";
import { social } from "@/lib/social";
import { cupMatchMetadata, CupMatchView } from "@/components/CupMatchPage";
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
import { trackRecord } from "@/lib/scoreboard-view";
import { currentRuns, RUN_TITLE, runText } from "@/lib/streaks";
import { IndexTrend } from "@/components/IndexTrend";
import { CONTEXT_TEXT, luckLine, recentLoad, scheduleLines, shortRestRecord } from "@/lib/match-context";
import { isTimed } from "@/lib/team-features";
import { luckTable } from "@/lib/scoreboard-view";
import { afterLine, aroundMatch, trendLine, trendSeries, TREND_TEXT, verdict } from "@/lib/index-trend";
import { Layer, DataTable, Meetings, Compare, Recent, Past, Model, Mystic, seasonLabel } from "@/components/MatchParts";

/** Trang trận: trận Champions League có trang riêng (`CupMatchPage`), vì bảng, mô hình và lịch sử của cúp khác giải quốc nội. */
async function find(locale: Locale, slug: string) {
  const league = await getLeagueOfMatch(locale, slug);
  const match = league?.matches.find((m) => (locale === "vi" ? m.slug_vi : m.slug_en) === slug);
  if (!league || !match) notFound();
  const team = (id: number) => league.teams.find((t) => t.id === id)!;
  return { league, match, home: team(match.home_team_id), away: team(match.away_team_id) };
}

/** Dựng sẵn các trận quanh hôm nay; trận khác dựng khi có người mở. */
export async function matchSlugs(locale: Locale) {
  const [leagues, cup] = await Promise.all([getLeagues(), getChampionsLeague()]);
  return [...leagues, ...(cup ? [cup] : [])].flatMap(({ matches }) => {
    const { upcoming, results } = schedule(matches);
    return [...upcoming.slice(0, 10), ...results.slice(0, 10)].map((m) => ({ locale, slug: locale === "vi" ? m.slug_vi : m.slug_en }));
  });
}

export async function matchMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const cup = await getCupOfMatch(locale, slug);
  if (cup) return cupMatchMetadata(locale, cup, slug);
  const { league, match, home, away } = await find(locale, slug);
  const text = matchText(locale);
  const names = { home: home.name, away: away.name };
  // Trang tiếng Việt hiện giờ Việt Nam, nên ngày trong mô tả cũng theo giờ Việt Nam.
  const date = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: locale === "vi" ? "Asia/Ho_Chi_Minh" : "UTC", dateStyle: "long" }).format(new Date(match.kickoff_at));
  const page = { title: text.title(names), description: text.description(names, date), path: matchPath(locale, match) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, (l) => matchPath(l, match)), ...social(locale, page, { match: match.id, league: league.key }) };
}

export async function MatchView({ locale, slug }: { locale: Locale; slug: string }) {
  const cup = await getCupOfMatch(locale, slug);
  if (cup) return <CupMatchView locale={locale} cup={cup} slug={slug} />;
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
  const restOf = (id: number) => (isTimed(match) ? restDays(league.matches, id, match.kickoff_at) : null);
  const scheduleNotes = [home, away].flatMap((team) => scheduleLines(locale, team.short_name, { rest: restOf(team.id), load: recentLoad(league.matches, team.id, match.kickoff_at), record: shortRestRecord(prior, team.id) }));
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
        <DataTable home={homeSide} away={awaySide} rest={{ home: restOf(home.id), away: restOf(away.id) }} names={names} locale={locale} power={power} />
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
