import { europeBand, europeLabel, europeNote } from "@/lib/europe-places";
import { crest } from "@/components/Crest";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { shownAliases } from "@/lib/aliases";
import { leagueLd, teamLd } from "@/lib/schema";
import { jsonLd } from "@/lib/text";
import { CUP_NAME, cupRound } from "@/lib/cup-view";
import { calendarLinkText, calendarPath, teamCalendar } from "@/lib/calendar";
import type { Metadata } from "next";
import { PageJump } from "@/components/PageJump";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { getKnowledge } from "@/lib/kb";
import { isRanking, kbPath, rulesEntry } from "@/lib/kb-view";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { methodPath, methodText } from "@/lib/method-text";
import { RaceChart } from "@/components/RaceChart";
import { TopStakes } from "@/components/Stakes";
import { LiveScore } from "@/components/Live";
import { ByKickoff, LocalTime, ZoneNote } from "@/components/LocalTime";
import { SeasonOutlook, TeamIndex, TeamProfile, teamProfile } from "@/components/Outlook";
import { athletePath } from "@/lib/athlete-text";
import { leagueInfo, type LeagueKey } from "@/lib/leagues";
import { getChampionsLeague, getCupOfTeam, getExpectations, getLeague, getLeagueOfTeam, getLeagues, getMatchStakes, getPredictions, getSeasonForecast, getSeasonTrend, getPastScorers, getScorers, getSquad, type SeasonForecast, type League, type SquadPlayer } from "@/lib/football";
import { FavouriteButton, MyTeam } from "@/components/Favourite";
import { WhatIf } from "@/components/WhatIf";
import { nextRound, packPlayed } from "@/lib/what-if";
import { social } from "@/lib/social";
import { teamCards } from "@/lib/favourite";
import { teamStory, teamStoryLabels } from "@/lib/team-summary";
import { leagueFacts, leagueStory, leagueStoryLabels } from "@/lib/league-summary";
import { footballText } from "@/lib/football-text";
import { alternatesOf, buildRace, DEFAULT_ORDER, SERIES_COLORS, leaguePath, resultFor, schedule, squadAges, standings, teamPath, type Match, type Result, type Standing } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { goalsByTeam, rankScorers, pastBySlug } from "@/lib/scorers-view";
import { rankHistory, strengthPoints, venueStandings } from "@/lib/table-view";
import { RankChart, StrengthChart, type RankZone } from "@/components/TableCharts";
import { Tabs } from "@/components/TableCharts";
import { HOME_TEXT, verdict } from "@/lib/home-text";
import { ResultBadge, ResultList, ScorerTable, SeasonOddsRows, StandingsTabs, type StandingRow, type TeamLink } from "@/components/LeagueTables";
import { matchPath } from "@/lib/match-view";
import { FIXTURES_TEXT, fixturesPath, teamFixturesPath } from "@/lib/season-fixtures";
import { parseDate } from "@/packages/mystic/sports/athletes";
import { ageOn, vietnamToday } from "@/packages/mystic/sports/day-reading";
import { ArticlesAbout } from "@/components/Articles";
import { currentRuns, runText } from "@/lib/streaks";
import { luckLine } from "@/lib/match-context";
import { luckTable } from "@/lib/scoreboard-view";

const SHOWN = 10;
/** Menu ngữ cảnh của trang giải và trang đội. */
export const JUMP = {
  vi: { board: "Lịch và kết quả", progress: "Số trận đã đá", label: "Các phần của trang", matches: "Lịch đấu", forecast: "Dự báo", whatIf: "Giả sử", numbers: "Phong độ", squad: "Cầu thủ" },
  en: { board: "Fixtures and results", progress: "Matches played", label: "On this page", matches: "Fixtures", forecast: "Forecast", whatIf: "What if", numbers: "Form", squad: "Squad" },
} as const;

const nameOf = (league: Pick<League, "key">, locale: Locale) => leagueInfo(league.key).name[locale];

/** Các giải đã có dữ liệu, cho đường dẫn dựng sẵn. */
export async function leagueSlugs(locale: Locale) {
  return (await getLeagues()).map((l) => ({ locale, league: leagueInfo(l.key).slug[locale] }));
}

export async function leagueMetadata(locale: Locale, key: LeagueKey): Promise<Metadata> {
  const text = footballText(locale);
  const league = await getLeague(key);
  const name = leagueInfo(key).name[locale];
  const page = { title: league ? text.leagueTitle(name, league.season) : name, description: league ? `${name}. ${text.leagueIntro(league.season)}` : text.empty, path: leaguePath(locale, key) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, (l) => leaguePath(l, key)), ...social(locale, page, { league: key }) };
}

/** Số trên trang gồm tới trận nào: người đọc và máy trích dẫn biết ngay bảng này còn mới không. */
function AsOf({ league, locale }: { league: League; locale: Locale }) {
  const last = schedule(league.matches).results[0];
  if (!last) return null;
  const name = (id: number) => league.teams.find((t) => t.id === id)!.short_name;
  return <p className="mt-2 text-sm text-neutral-600">{footballText(locale).asOf} <Link href={matchPath(locale, last)} className="underline">{name(last.home_team_id)} {last.home_score}–{last.away_score} {name(last.away_team_id)}</Link>, <LocalTime iso={last.kickoff_at} confirmed={last.kickoff_confirmed} locale={locale} time={false} />.</p>;
}

export async function LeagueView({ locale, leagueKey }: { locale: Locale; leagueKey: LeagueKey }) {
  const jump = JUMP[locale];
  const text = footballText(locale);
  const league = await getLeague(leagueKey);
  if (!league) {
    return (
      <>
        <h1 className="text-3xl font-bold">{leagueInfo(leagueKey).name[locale]}</h1>
        <p className="mt-6 text-lg">{text.empty}</p>
      </>
    );
  }
  const { upcoming, results } = schedule(league.matches);
  const now = new Date().getTime();
  const open = upcoming.filter((m) => m.status === "scheduled" && Date.parse(m.kickoff_at) > now);
  const [soon, latest] = [upcoming.slice(0, SHOWN), results.slice(0, SHOWN)];
  const [forecast, { stakes }, scorers, said] = await Promise.all([getSeasonForecast(league.season_id), getMatchStakes(open.map((m) => m.id)), getScorers(league.season_id), getPredictions([...soon, ...latest].map((m) => m.id).sort((a, b) => a - b))]);
  // Mục điều lệ đã đăng của giải này, nếu có ở ngôn ngữ đang xem: người đọc bấm sang để đọc đủ suất châu Âu, xuống hạng, play-off.
  const rules = rulesEntry(await getKnowledge(locale), leagueInfo(leagueKey).name[locale], locale);
  const topScorer = rankScorers(scorers, goalsByTeam(league.matches), 1)[0];
  const facts = leagueFacts({ teams: league.teams, matches: league.matches, tiebreakers: league.tiebreakers, zones: league.zones, title: (forecast?.teams ?? []).map((t) => ({ team_id: t.team_id, p: t.title })), scorer: topScorer ?? null });
  const story = facts ? leagueStory(locale, facts) : [];
  const table = standings(league.teams, league.matches, league.tiebreakers);
  const ld = leagueLd({ name: SITE_NAME, url: SITE_URL }, {
    name: nameOf(league, locale), path: leaguePath(locale, league.key), season: text.leagueIntro(league.season),
    teams: league.teams.map((t) => ({ name: t.name, path: teamPath(locale, t.slug) })),
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <Crumbs locale={locale} trail={[{ name: nameOf(league, locale), path: leaguePath(locale, league.key) }]} />
      <div className="cards">
        <header className="lg-hero">
          <div className="flex items-start gap-4">
            {crest({ crest: leagueInfo(leagueKey).emblem }, "xl", true)}
            <div className="min-w-0">
              <h1 className="text-3xl font-bold sm:text-4xl">{nameOf(league, locale)}</h1>
              <p className="mt-2">{text.leagueIntro(league.season)}</p>
              <AsOf league={league} locale={locale} />
            </div>
          </div>
          <div className="sp-progress mt-0! w-full self-center"><p><span>{jump.progress}</span><b className="tabular-nums">{results.length}/{league.matches.length}</b></p><span aria-hidden="true"><i style={{ width: `${(results.length / Math.max(1, league.matches.length)) * 100}%` }} /></span></div>
        </header>
        {story.length > 1 && (
          <section aria-labelledby="tom-tat-giai">
            <h2 id="tom-tat-giai" className="text-sm font-bold uppercase">
              {leagueStoryLabels(locale).label}
            </h2>
            <p className="mt-2 max-w-4xl sm:text-lg">{story.join(" ")}</p>
            <p className="mt-2 text-sm text-neutral-600">{leagueStoryLabels(locale).note}</p>
          </section>
        )}
        <PageJump label={jump.label} items={[
          [true, "bang", text.table], [true, "lich-dau", jump.matches], [Boolean(forecast), "ca-mua", jump.forecast], [nextRound(league.matches, now).length > 0, "gia-su", jump.whatIf],
        ]} />
        <section aria-labelledby="bang" className="@container lg:col-span-7 xl:col-span-8">
          <h2 id="bang" className="scroll-mt-16 text-xl font-bold">
            {text.table}
          </h2>
          <StandingsTabs label={text.views.label} labels={[text.views.all, text.views.home, text.views.away]} teams={Object.fromEntries(league.teams.map((t) => [t.id, { name: t.short_name, href: teamPath(locale, t.slug), crest: t.crest, code: t.code }]))}
            tables={[table, venueStandings(league.teams, league.matches, "home"), venueStandings(league.teams, league.matches, "away")].map((rows) => rows.map(packStanding))}
            form={Object.fromEntries(table.map((r) => [r.team_id, r.form]))} head={text.columns} results={text.result} zones={rankZones(league, locale)} />
          <p className="mt-3 text-sm text-neutral-600">{text.tableNote((league.tiebreakers ?? DEFAULT_ORDER).map((t) => text.tiebreakers[t]).join(locale === "vi" ? ", rồi " : ", then "), league.teams.flatMap((t) => (t.deducted ? [{ name: t.short_name, points: t.deducted }] : [])))} {text.views.venueNote}{rules && <> <Link href={kbPath(locale, rules.slug)} className="font-semibold underline">{isRanking(rules, locale) ? text.rulesLink : text.formatLink}</Link></>}</p>
        </section>
        <section aria-labelledby="lich-dau" className="lg:col-span-5 xl:col-span-4">
          <h2 id="lich-dau" className="scroll-mt-16 text-xl font-bold">{jump.board}</h2>
          <Tabs label={jump.board} labels={[text.upcoming, text.results]}>
            <Matches matches={soon} league={league} locale={locale} said={said} />
            <Matches matches={latest} league={league} locale={locale} said={said} />
          </Tabs>
          <p className="mt-2"><Link href={fixturesPath(locale, league.key)} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{FIXTURES_TEXT[locale].more(league.matches.length)} →</Link></p>
        </section>
        <TopStakes matches={open} stakes={stakes} teams={league.teams} locale={locale} />
        {forecast && <SeasonOddsTable forecast={forecast} league={league} locale={locale} />}
        <SeasonOutlook league={league} locale={locale} />
        <Scorers league={league} locale={locale} />
        <WhatIfSection league={league} now={now} locale={locale} />
        <Strength league={league} locale={locale} />
      </div>
      <Notes league={league} locale={locale} />
    </>
  );
}

export function Notes({ league, locale, className = "mt-10" }: { league: League; locale: Locale; className?: string }) {
  return (
    <div className={`${className} space-y-1 text-sm text-neutral-600`}>
      <p>
        <ZoneNote locale={locale} /> {footballText(locale).delayed}
      </p>
      <p lang="en">{league.attribution}.</p>
      {league.teams.some((t) => t.venue || t.founded) && <p>{footballText(locale).venueCredit}</p>}
    </div>
  );
}

/** "Giả sử": chọn trận ở máy chủ lúc dựng trang, tính lại bảng ở máy người đọc. Chỉ gửi xuống các trường phép xếp hạng cần. */
function WhatIfSection({ league, now, locale }: { league: League; now: number; locale: Locale }) {
  const fixtures = nextRound(league.matches, now);
  if (fixtures.length === 0) return null;
  const day = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { weekday: "short", day: "numeric", month: "numeric", timeZone: locale === "vi" ? "Asia/Ho_Chi_Minh" : "Europe/London" });
  return (
    <WhatIf teams={league.teams.map((t) => ({ id: t.id, slug: t.slug, name: t.name, short_name: t.short_name, ...(t.deducted ? { deducted: t.deducted } : {}) }))}
      played={packPlayed(league.matches)} fixtures={fixtures.map((m) => ({ ...m, slug_vi: "", slug_en: "" }))}
      tiebreakers={league.tiebreakers} dates={Object.fromEntries(fixtures.map((m) => [m.id, day.format(new Date(m.kickoff_at))]))} locale={locale} />
  );
}

const linkOf = (locale: Locale, t: { name: string; slug: string }): TeamLink => ({ name: t.name, href: teamPath(locale, t.slug) });
const packStanding = (r: Omit<Standing, "form">): StandingRow => [r.team_id, r.rank, r.played, r.won, r.drawn, r.lost, r.gf, r.ga, r.points];

export function Form({ form, locale }: { form: Result[]; locale: Locale }) {
  return <ResultList form={form} text={footballText(locale).result} />;
}

function Matches({ matches, league, locale, teamId, said, cup = null }: { /** Dự đoán đã khoá, để hiện thanh xác suất dưới mỗi trận. */ said?: Awaited<ReturnType<typeof getPredictions>>; matches: Match[]; league: League; locale: Locale; teamId?: number; /** Cúp châu Âu có trận nằm trong danh sách. */ cup?: Awaited<ReturnType<typeof getCupOfTeam>> }) {
  const text = footballText(locale);
  const inCup = new Set(cup?.matches);
  const teamOf = (id: number) => (league.teams.find((t) => t.id === id) ?? cup?.teams.find((t) => t.id === id))!;
  const teamName = (id: number) => teamOf(id).name;
  const roundOf = (m: Match) => (inCup.has(m) ? [CUP_NAME, cupRound(locale, m)].filter(Boolean).join(", ") : m.round && text.round(m.round));
  const name = (id: number): ReactNode => {
    const team = teamOf(id);
    // Đối thủ ở cúp có thể không có trang đội: chỉ ghi tên, trang trận dẫn tiếp.
    return id === teamId || !league.teams.includes(team) ? (
      <span className={`inline-flex items-center gap-1.5 ${id === teamId ? "font-bold" : ""}`}>{crest(team, "sm")}{team.short_name}</span>
    ) : (
      <Link href={teamPath(locale, team.slug)} className="inline-flex items-center gap-1.5 hover:underline">
        {crest(team, "sm")}{team.short_name}
      </Link>
    );
  };
  return (
    <div>
      {matches.length === 0 && <p className="mt-3">{text.none}</p>}
      <ol className="mt-3 border-t border-neutral-200">
        {matches.map((m) => {
          const result = teamId === undefined ? null : resultFor(teamId, m);
          return (
            <li key={m.id} className="border-b border-neutral-200 py-3">
              <p className="text-sm text-neutral-600">
                <LocalTime iso={m.kickoff_at} confirmed={m.kickoff_confirmed} locale={locale} time={m.status !== "finished"} />
                {roundOf(m) && <> · {roundOf(m)}</>}
              </p>
              <div className="mt-1 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-1.5 wrap-break-word text-sm min-[24rem]:gap-x-2 min-[24rem]:text-[0.9375rem] sm:gap-x-3 sm:text-base">
                {name(m.home_team_id)}
                <Link href={matchPath(locale, m)} aria-label={text.matchLink(teamName(m.home_team_id), teamName(m.away_team_id))}
                  className="min-w-11 rounded sm:min-w-14 bg-neutral-100 px-2 py-1 text-center font-bold tabular-nums hover:bg-neutral-900 hover:text-white">
                  <LiveScore id={m.id} iso={m.kickoff_at} confirmed={m.kickoff_confirmed} done={m.status === "finished"}>
                    {m.home_score !== null ? `${m.home_score}–${m.away_score}` : m.status === "scheduled" ? <ByKickoff iso={m.kickoff_at} confirmed={m.kickoff_confirmed} before={text.versus} after={text.awaiting} /> : text.live}
                  </LiveScore>
                </Link>
                {name(m.away_team_id)}
                {result ? <ResultBadge result={result} text={text.result} /> : <span />}
              </div>
              {said && <Said p={said.get(m.id)?.model} match={m} locale={locale} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Xác suất Radar AI đã khoá, một dòng dưới trận; trận đã xong thì thêm đúng hay sai. Cùng cách trình bày với trang chủ. */
export function Said({ p, match: m, locale }: { p: { p_home: number; p_draw: number; p_away: number } | null | undefined; match: Match; locale: Locale }) {
  if (!p) return null;
  const text = HOME_TEXT[locale], pct = [p.p_home, p.p_draw, p.p_away].map((x) => Math.round(x * 100)) as [number, number, number];
  const told = m.status === "finished" && m.home_score !== null && m.away_score !== null ? verdict([p.p_home, p.p_draw, p.p_away], [m.home_score, m.away_score]) : null;
  return (
    <p className="mt-1.5 flex items-center justify-center gap-2 text-xs text-neutral-600">
      <span className={`font-bold whitespace-nowrap ${told && !told.hit ? "" : "text-accent"}`}>{told ? (told.hit ? `✓ ${text.right}` : `✕ ${text.wrong}`) : text.model}</span>
      <span role="img" aria-label={text.locked(...pct)} className="flex h-1.5 w-24 gap-0.5 overflow-hidden rounded-full">
        {(["bg-accent", "bg-neutral-400", "bg-neutral-900"] as const).map((tone, i) => <span key={tone} className={tone} style={{ width: `${pct[i]}%` }} />)}
      </span>
      <span aria-hidden="true" className="tabular-nums">{pct.map((n, i) => <span key={i}>{i > 0 && " · "}<span className={told?.outcome === i ? "font-bold text-neutral-900 underline underline-offset-2" : ""}>{n}</span></span>)}</span>
    </p>
  );
}

const findTeam = async (slug: string) => {
  const league = await getLeagueOfTeam(slug);
  const team = league?.teams.find((t) => t.slug === slug);
  return league && team ? { league, team } : notFound();
};

export async function teamSlugs(locale: Locale) {
  return (await getLeagues()).flatMap((l) => l.teams).map((t) => ({ locale, slug: t.slug }));
}

/** Tệp lịch thi đấu của đội; `stamp` do nơi gọi đưa vào. */
export async function teamCalendarFile(locale: Locale, slug: string, stamp: number): Promise<string> {
  const { league, team } = await findTeam(slug);
  return teamCalendar(locale, { team, league: nameOf(league, locale), season: league.season, teams: league.teams, matches: league.matches, cup: await getCupOfTeam(team.id), origin: SITE_URL, stamp });
}

export async function teamMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { league, team } = await findTeam(slug);
  // Mô tả lấy từ hồ sơ nhanh khi đã có Index; chưa có thì dùng câu giới thiệu chung.
  const { sentences } = await teamProfile(league, team.id, locale);
  const description = sentences.length >= 2 ? sentences.slice(0, 2).join(" ") : footballText(locale).teamIntro(team.name, league.season);
  const title = footballText(locale).teamTitle(team.name, league.season);
  return { title, description, alternates: alternatesOf(locale, (l) => teamPath(l, slug)), ...social(locale, { title, description, path: teamPath(locale, slug) }, { team: team.id, league: league.key }) };
}

export async function TeamView({ locale, slug }: { locale: Locale; slug: string }) {
  const { league, team } = await findTeam(slug);
  const text = footballText(locale);
  const squad = await getSquad(league.season_id, team.id);
  const cup = await getCupOfTeam(team.id);
  // Hai danh sách trận tính cả cúp; bảng, phong độ và câu "trận tới ở giải" chỉ theo giải.
  const { upcoming, results } = schedule([...league.matches, ...(cup?.matches ?? [])], team.id);
  const [soon, latest] = [upcoming.slice(0, 5), results.slice(0, 5)];
  const [said, profile] = await Promise.all([getPredictions([...soon, ...latest].map((m) => m.id).sort((a, b) => a - b)), teamProfile(league, team.id, locale)]);
  const table = standings(league.teams, league.matches, league.tiebreakers);
  const row = table.find((r) => r.team_id === team.id)!;
  const fit = strengthPoints(league.teams, league.matches)?.points.find((p) => p.team_id === team.id);
  const venueRank = (side: "home" | "away") => venueStandings(league.teams, league.matches, side).find((r) => r.team_id === team.id);
  const [homeRow, awayRow] = [venueRank("home"), venueRank("away")];
  const topScorer = rankScorers((await getScorers(league.season_id)).filter((r) => r.team_id === team.id), goalsByTeam(league.matches), 1)[0];
  const next = schedule(league.matches, team.id).upcoming.find((m) => m.status === "scheduled");
  const rival = next && league.teams.find((t) => t.id === (next.home_team_id === team.id ? next.away_team_id : next.home_team_id));
  const story = teamStory(locale, {
    name: team.short_name, size: league.teams.length, rank: row.rank, points: row.points, played: row.played, form: row.form,
    ranks: rankHistory(league.teams, league.matches, league.tiebreakers, team.id).map((s) => s.rank),
    strength: fit ? { attack_rank: fit.attack_rank, defence_rank: fit.defence_rank } : null,
    // Mỗi bảng cần ít nhất ba trận mới đáng so.
    venue: homeRow && awayRow && homeRow.played >= 3 && awayRow.played >= 3 ? { home_rank: homeRow.rank, away_rank: awayRow.rank } : null,
    scorer: topScorer ? { name: topScorer.name, goals: topScorer.goals, team_goals: goalsByTeam(league.matches).get(team.id) ?? 0 } : null,
    next: next && rival ? { opponent: rival.short_name, opponent_rank: table.find((r) => r.team_id === rival.id)!.rank, at_home: next.home_team_id === team.id } : null,
  });
  // Chuỗi trận đang diễn ra (thắng liền, bất bại, sạch lưới…) nối vào cuối đoạn tóm tắt.
  if (story.length > 0) story.push(...runText(locale, team.short_name, currentRuns(league.matches, team.id)));
  // Điểm thật so với mức mô hình kỳ vọng: cùng cách tính với trang bảng điểm và trang trận.
  const luck = story.length > 0 ? luckLine(locale, team.short_name, luckTable(league.matches, await getExpectations(league.season_id)).find((r) => r.team_id === team.id)) : null;
  if (luck) story.push(luck);
  const aliases = shownAliases(team.slug, locale, team.name);
  const ld = teamLd({ name: SITE_NAME, url: SITE_URL }, {
    name: team.name, path: teamPath(locale, team.slug), aliases, crest: team.crest, venue: team.venue?.name,
    league: { name: nameOf(league, locale), path: leaguePath(locale, league.key) },
  });
  const jump = JUMP[locale];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <Crumbs locale={locale} trail={[{ name: nameOf(league, locale), path: leaguePath(locale, league.key) }, { name: team.name, path: teamPath(locale, team.slug) }]} />
      <div className="cards">
        <header className="lg-hero">
          <div className="flex items-start gap-4">
            <span className="shrink-0">{crest(team, "xl")}</span>
            <div className="min-w-0">
              <h1 className="wrap-anywhere text-[1.375rem] font-bold min-[24rem]:text-2xl min-[27rem]:text-3xl sm:text-4xl">{team.name}</h1>
              {aliases.length > 0 && <p className="mt-1 text-neutral-600">{text.aliases(aliases)}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 sm:text-lg">
                <p>{text.position(row.rank, row.points, row.played)}</p>
                <Form form={row.form} locale={locale} />
              </div>
              <AsOf league={league} locale={locale} />
            </div>
          </div>
          <div className="text-sm lg:border-l lg:border-neutral-200 lg:pl-6">
            <FavouriteButton slug={team.slug} locale={locale} />
            <p>
              {/* Tệp tải về, không phải trang: dùng thẻ a thường để Next.js không tải trước. */}
              <a href={calendarPath(locale, team.slug)} className="inline-flex min-h-11 items-center underline hover:no-underline">
                {calendarLinkText(locale)}
              </a>
            </p>
            {team.founded && <p className="text-neutral-600">{text.founded(team.founded)}</p>}
            {team.venue && <p className="mt-1 text-neutral-600">{text.venue(team.venue.name, team.venue.capacity === null ? null : team.venue.capacity.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB"))}</p>}
          </div>
        </header>
        {story.length > 1 && (
          <section aria-labelledby="tom-tat-doi" className={profile.sentences.length > 1 ? "lg:col-span-6" : ""}>
            <h2 id="tom-tat-doi" className="text-sm font-bold uppercase">
              {teamStoryLabels(locale).label}
            </h2>
            <p className="mt-2 max-w-4xl sm:text-lg">{story.join(" ")}</p>
            <p className="mt-2 text-sm text-neutral-600">{teamStoryLabels(locale).note}</p>
          </section>
        )}
        <TeamProfile league={league} teamId={team.id} locale={locale} className={story.length > 1 ? "lg:col-span-6" : ""} />
        <PageJump label={jump.label} items={[[true, "lich-dau", jump.matches], [row.played >= 3, "vi-tri", jump.numbers], [squad.length > 0, "doi-hinh", jump.squad]]} />
        <section aria-labelledby="lich-dau" className="lg:col-span-6">
          <h2 id="lich-dau" className="scroll-mt-16 text-xl font-bold">{text.upcoming}</h2>
          <Matches matches={soon} league={league} cup={cup} locale={locale} teamId={team.id} said={said} />
          <p className="mt-2"><Link href={teamFixturesPath(locale, league.key, team.slug)} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{FIXTURES_TEXT[locale].moreTeam} →</Link></p>
        </section>
        <section aria-labelledby="ket-qua" className="lg:col-span-6">
          <h2 id="ket-qua" className="text-xl font-bold">{text.results}</h2>
          <Matches matches={latest} league={league} cup={cup} locale={locale} teamId={team.id} said={said} />
        </section>
        <ArticlesAbout locale={locale} about={{ team_id: team.id }} name={team.name} />
        <RankSection league={league} teamId={team.id} locale={locale} />
        <TeamIndex league={league} teamId={team.id} locale={locale} />
        <Strength league={league} locale={locale} teamId={team.id} />
        <Scorers league={league} locale={locale} teamId={team.id} />
        {squad.length > 0 && <Squad squad={squad} locale={locale} />}
      </div>
      <Notes league={league} locale={locale} />
    </>
  );
}

/** Các nhóm hạng theo điều lệ, dùng cho biểu đồ vị trí và vạch màu ở bảng xếp hạng. */
function rankZones(league: League, locale: Locale): RankZone[] {
  const columns = footballText(locale).season.columns, band = europeBand(league.europe);
  const zones = league.zones.flatMap((z): RankZone[] => (z.key === "top4" ? [{ from: 1, to: z.to, label: columns.top4, tone: "up" }] : z.key === "relegation" ? [{ from: z.from, to: z.to, label: columns.relegation, tone: "down" }] : []));
  if (band) zones.push({ ...band, label: europeLabel(locale), tone: "mid" });
  return zones.sort((a, b) => a.from - b.from);
}

/** Hạng của đội sau từng trận đã đá. Cần ít nhất ba trận mới vẽ. */
function RankSection({ league, teamId, locale }: { league: League; teamId: number; locale: Locale }) {
  const text = footballText(locale).rank;
  const steps = rankHistory(league.teams, league.matches, league.tiebreakers, teamId);
  if (steps.length < 3) return null;
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const name = (id: number) => league.teams.find((t) => t.id === id)?.short_name ?? "";
  const points = steps.map((s) => ({
    rank: s.rank,
    read: text.read(s.n, new Date(s.date).toLocaleDateString(tag, { day: "numeric", month: "numeric", timeZone: "Asia/Ho_Chi_Minh" }), s.result, s.score, name(s.opponent_id), s.at_home, s.rank, s.points),
  }));
  const ranks = steps.map((s) => s.rank);
  const zones = rankZones(league, locale);
  const note = europeNote(locale, league.europe, league.conference_by_league_cup);
  return (
    <section aria-labelledby="vi-tri" className="lg:col-span-6">
      <h2 id="vi-tri" className="scroll-mt-16 text-xl font-bold">{text.title}</h2>
      <p className="mt-2">{text.summary(Math.min(...ranks), Math.max(...ranks), ranks.at(-1)!)}</p>
      <div className="mt-4">
        <RankChart points={points} size={league.teams.length} zones={zones} label={text.title} help={text.help} first={text.first} last={text.last(steps.length)} />
      </div>
      {note && <p className="mt-3 text-sm text-neutral-600">{note}</p>}
    </section>
  );
}

/** Bản đồ công–thủ của giải; trên trang đội thì tô nổi đội đó. */
function Strength({ league, locale, teamId }: { league: League; locale: Locale; teamId?: number }) {
  const text = footballText(locale).strength;
  const fit = strengthPoints(league.teams, league.matches);
  if (!fit) return null;
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const size = fit.points.length;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const two = (v: number) => v.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dots = fit.points.map((p) => ({ id: p.team_id, short: p.code ?? p.short_name, href: teamPath(locale, p.slug), attack: p.attack, concede: p.concede, read: text.read(p.name, p.attack, p.concede, p.attack_rank, p.defence_rank, size) }));
  const id = teamId === undefined ? "cong-thu" : "cong-thu-doi";
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="text-xl font-bold">{teamId === undefined ? text.title : text.teamTitle}</h2>
      <div className="mt-3">
        <StrengthChart dots={dots} highlight={teamId} label={text.title} help={text.help} axisX={text.axisX} axisY={text.axisY} corners={text.corners}>
          <details className="open-wide mt-3 max-w-xl lg:mt-0">
            <summary className="cursor-pointer py-1 underline">{text.table}</summary>
            <table className="mt-2 w-full text-neutral-900 tabular-nums">
              <thead className="border-b border-neutral-900 text-left">
                <tr>
                  <th scope="col" className="py-1 pr-3">{text.team}</th>
                  <th scope="col" className="px-2 py-1 text-right">{text.attack}</th>
                  <th scope="col" className="py-1 pl-2 text-right">{text.defence}</th>
                </tr>
              </thead>
              <tbody>
                {[...fit.points].sort((a, b) => b.attack / b.concede - a.attack / a.concede).map((p) => (
                  <tr key={p.team_id} className={`border-b border-neutral-200 ${p.team_id === teamId ? "font-bold" : ""}`}>
                    <th scope="row" className="py-1 pr-3 text-left font-[inherit]">{p.name}</th>
                    <td className="px-2 py-1 text-right">{pct(p.attack)}</td>
                    <td className="py-1 pl-2 text-right">{pct(p.concede)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <p className="mt-3 max-w-3xl">{text.note(fit.matches, two(fit.home_goals), two(fit.away_goals))}</p>
        </StrengthChart>
      </div>
    </section>
  );
}

const SCORERS_SHOWN = 10;

/** Bảng ghi bàn của giải, hoặc của một đội khi có `teamId`. Thanh ngang cùng một thang trong bảng; phần nhạt là phạt đền. */
async function Scorers({ league, locale, teamId }: { league: League; locale: Locale; teamId?: number }) {
  const text = footballText(locale).scorers;
  const year = Number.parseInt(league.season, 10);
  const [all, lastRows] = await Promise.all([getScorers(league.season_id), Number.isInteger(year) ? getPastScorers(year - 1) : []]);
  const last = pastBySlug(lastRows);
  const lastSeason = `${year - 1}/${String(year % 100).padStart(2, "0")}`;
  const lines = rankScorers(teamId === undefined ? all : all.filter((r) => r.team_id === teamId), goalsByTeam(league.matches), teamId === undefined ? 30 : 10);
  if (lines.length === 0) return null;
  const top = lines[0]!.goals;
  // Cột mùa trước chỉ hiện khi ít nhất một người trong bảng có số.
  const showLast = lines.some((l) => last.has(l.slug));
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);
  const updated = new Date(Math.max(...lines.map((l) => Date.parse(l.recorded_at)))).toLocaleDateString(tag, { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
  const id = teamId === undefined ? "ghi-ban" : "ghi-ban-doi";
  const rows = lines.map((l) => {
    const team = teamId === undefined ? league.teams.find((t) => t.id === l.team_id) : undefined;
    const penalties = l.open_play === null ? 0 : l.goals - l.open_play, before = last.get(l.slug);
    return {
      name: l.name, href: athletePath(locale, l.slug), rank: l.rank, team: team ? linkOf(locale, { name: team.short_name ?? team.name, slug: team.slug }) : null,
      goals: l.goals, penalties, bar: text.bar(l.goals, penalties || null), played: l.played,
      per_match: l.per_match === null ? "–" : l.per_match.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), share: pct(l.team_share),
      last: showLast ? (before ? text.lastCell(before.goals, before.played) : "–") : null,
    };
  });
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="text-xl font-bold">{teamId === undefined ? text.title : text.teamTitle}</h2>
      <ScorerTable rows={rows} top={top} shown={SCORERS_SHOWN} more={text.more(lines.length - SCORERS_SHOWN)}
        head={{ player: text.player, goals: text.goals, played: text.played, per_match: text.perMatch, share: text.share, share_help: text.shareHelp, last: showLast ? text.last(lastSeason) : null, last_help: text.lastHelp }} />
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.penaltyKey} {text.share}: {text.shareHelp} {text.note(updated)}{showLast && <> {text.last(lastSeason)}: {text.lastHelp}</>}</p>
    </section>
  );
}

const ageOf = (p: SquadPlayer, today: ReturnType<typeof vietnamToday>) => (p.born ? ageOn(parseDate(p.born), today) : p.minor_age);

function Squad({ squad, locale }: { squad: SquadPlayer[]; locale: Locale }) {
  const text = footballText(locale);
  const today = vietnamToday();
  const ages = squadAges(squad.flatMap((p) => { const age = ageOf(p, today); return age === null ? [] : [{ name: p.name, age }]; }));
  const groups = (["goalkeeper", "defender", "midfielder", "forward", "unknown"] as const)
    .map((key) => ({ key, players: squad.filter((p) => (p.position ?? "unknown") === key) }))
    .filter((g) => g.players.length > 0);
  return (
    <section aria-labelledby="doi-hinh" className="mt-12">
      <h2 id="doi-hinh" className="scroll-mt-16 text-xl font-bold">
        {text.squad}
      </h2>
      {ages && (
        <p className="mt-2 max-w-3xl">
          {text.ages(ages.mean.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }), ages.count, ages.youngest.name, ages.youngest.age, ages.oldest.name, ages.oldest.age)}
        </p>
      )}
      <div className="mt-4 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {groups.map((g) => (
          <div key={g.key}>
            <h3 className="border-b-2 border-neutral-900 pb-2 font-bold">{text.positions[g.key]}</h3>
            <ul>
              {g.players.map((p) => (
                <li key={p.slug} className="flex justify-between gap-3 border-b border-neutral-200 py-2">
                  <Link href={athletePath(locale, p.slug)} className="font-semibold hover:underline">
                    {p.name}
                  </Link>
                  {ageOf(p, today) !== null && <span className="shrink-0 text-neutral-600">{text.age(ageOf(p, today)!)}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Trang chủ: thẻ "Đội của bạn". Máy chủ dựng thẻ cho mọi đội; trình duyệt đọc lựa chọn trên máy rồi hiện đúng một thẻ. */
export async function MyTeamCard({ locale }: { locale: Locale }) {
  const [leagues, cup] = await Promise.all([getLeagues(), getChampionsLeague()]);
  if (leagues.length === 0) return null;
  const next = leagues.flatMap((l) => l.teams.flatMap((t) => schedule([...l.matches, ...(cup?.matches ?? [])], t.id).upcoming.find((m) => m.status === "scheduled")?.id ?? []));
  const predictions = await getPredictions([...new Set(next)].sort((a, b) => a - b));
  return <MyTeam cards={teamCards(leagues, (id) => predictions.get(id)?.model ?? null, locale, cup)} locale={locale} browse={leaguePath(locale, leagues[0]!.key)} />;
}

async function SeasonOddsTable({ forecast, league, locale }: { forecast: SeasonForecast; league: League; locale: Locale }) {
  const { season: text, columns } = footballText(locale);
  const number = (x: number, digits = 0) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const odds = [...forecast.teams].sort((a, b) => (b.mean_points ?? 0) - (a.mean_points ?? 0)).flatMap((r) => {
    const team = league.teams.find((t) => t.id === r.team_id);
    return team ? [{ ...linkOf(locale, { name: team.short_name, slug: team.slug }), mean: r.mean_points === null ? "–" : number(r.mean_points, 1), title: r.title, top4: r.top4, relegation: r.relegation }] : [];
  });
  const names = new Map(league.teams.map((t) => [t.id, t.name]));
  // Mỗi biểu đồ theo năm đội đang có xác suất cao nhất; đội dưới 1% không đáng một đường.
  const leaders = (kind: "title" | "relegation") => [...forecast.teams].filter((t) => t[kind] >= 0.01).sort((a, b) => b[kind] - a[kind]).slice(0, SERIES_COLORS.length).map((t) => t.team_id);
  const races = await Promise.all((["title", "relegation"] as const).map(async (kind) => ({ kind, race: buildRace(await getSeasonTrend(league.season_id, kind, leaders(kind)), names) })));
  const backfilled = races.map((r) => r.race?.backfilled_until).find(Boolean);
  return (
    <section aria-labelledby="ca-mua" className="mt-12">
      <h2 id="ca-mua" className="scroll-mt-16 text-xl font-bold">
        {text.title}
      </h2>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.intro(number(forecast.iterations))}</p>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div>
      <SeasonOddsRows rows={odds} head={{ team: columns.team, ...text.columns }} />
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">
        {text.note} {text.updated}: <LocalTime iso={forecast.as_of} locale={locale} />.{" "}
        <Link href={`${methodPath(locale)}#${methodText(locale).sections[3]!.id}`} className="underline">
          {methodText(locale).link}
        </Link>
      </p>
      </div>
      <div>
      {races.map(({ kind, race }) => race && (
        <div key={kind} className="mt-8 max-w-3xl">
          <h3 className="mb-3 font-bold">{text.races[kind]}</h3>
          <RaceChart race={race} locale={locale} label={text.races[kind]} help={text.chartHelp} tableLabel={text.table} dateLabel={text.date} />
        </div>
      ))}
      {backfilled && (
        <p className="mt-4 max-w-3xl text-sm text-neutral-600">
          {text.backfilled(new Date(backfilled).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }))}
        </p>
      )}
      </div>
      </div>
    </section>
  );
}
