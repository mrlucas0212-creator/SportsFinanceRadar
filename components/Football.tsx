import { europeBand, europeLabel, europeNote } from "@/lib/europe-places";
import { crest } from "@/components/Crest";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { leagueLd, teamLd } from "@/lib/schema";
import { jsonLd } from "@/lib/text";
import { SEARCH_TEXT } from "@/lib/search";
import { calendarLinkText, calendarPath, teamCalendar } from "@/lib/calendar";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { methodPath, methodText } from "@/lib/method-text";
import { RaceChart } from "@/components/RaceChart";
import { TopStakes } from "@/components/Stakes";
import { ByKickoff, LocalTime, ZoneNote } from "@/components/LocalTime";
import { SeasonOutlook, TeamIndex, TeamProfile, teamProfile } from "@/components/Outlook";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { athletePath } from "@/lib/athlete-text";
import { leagueInfo, type LeagueKey } from "@/lib/leagues";
import { getExpectations, getLeague, getLeagues, getMatchStakes, getPredictions, getSeasonForecast, getSeasonTrend, getPastScorers, getScorers, getSquad, type SeasonForecast, type League, type SquadPlayer } from "@/lib/football";
import { FavouriteButton, MyTeam } from "@/components/Favourite";
import { WhatIf } from "@/components/WhatIf";
import { nextRound } from "@/lib/what-if";
import { social } from "@/lib/social";
import { teamCards } from "@/lib/favourite";
import { teamStory, teamStoryLabels } from "@/lib/team-summary";
import { leagueFacts, leagueStory, leagueStoryLabels } from "@/lib/league-summary";
import { footballText } from "@/lib/football-text";
import { alternatesOf, buildRace, DEFAULT_ORDER, SERIES_COLORS, leaguePath, resultFor, schedule, squadAges, standings, teamPath, type Match, type Result, type Standing } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { goalsByTeam, rankScorers, pastBySlug } from "@/lib/scorers-view";
import { rankHistory, strengthPoints, venueStandings } from "@/lib/table-view";
import { RankChart, StrengthChart, Tabs, type RankZone } from "@/components/TableCharts";
import { matchText } from "@/lib/match-text";
import { matchPath } from "@/lib/match-view";
import { parseDate } from "@/packages/mystic/sports/athletes";
import { ageOn, vietnamToday } from "@/packages/mystic/sports/day-reading";
import { ArticlesAbout } from "@/components/Articles";
import { currentRuns, runText } from "@/lib/streaks";
import { luckLine } from "@/lib/match-context";
import { luckTable } from "@/lib/scoreboard-view";

const SHOWN = 10;
const RESULT_STYLE: Record<Result, string> = { win: "bg-green-700 text-white", draw: "bg-neutral-200 text-neutral-900", loss: "bg-red-700 text-white" };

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

export async function LeagueView({ locale, leagueKey }: { locale: Locale; leagueKey: LeagueKey }) {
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
  const [forecast, { stakes }, scorers] = await Promise.all([getSeasonForecast(league.season_id), getMatchStakes(open.map((m) => m.id)), getScorers(league.season_id)]);
  const topScorer = rankScorers(scorers, goalsByTeam(league.matches), 1)[0];
  const facts = leagueFacts({ teams: league.teams, matches: league.matches, tiebreakers: league.tiebreakers, zones: league.zones, title: (forecast?.teams ?? []).map((t) => ({ team_id: t.team_id, p: t.title })), scorer: topScorer ?? null });
  const story = facts ? leagueStory(locale, facts) : [];
  const ld = leagueLd({ name: SITE_NAME, url: SITE_URL }, {
    name: nameOf(league, locale), path: leaguePath(locale, league.key), season: text.leagueIntro(league.season),
    teams: league.teams.map((t) => ({ name: t.name, path: teamPath(locale, t.slug) })), home: { name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` },
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <h1 className="text-3xl font-bold">{nameOf(league, locale)}</h1>
      <p className="mt-3 text-lg">{text.leagueIntro(league.season)}</p>
      {story.length > 1 && (
        <section aria-labelledby="tom-tat-giai" className="mt-8 max-w-3xl border-l-4 border-neutral-900 pl-4">
          <h2 id="tom-tat-giai" className="text-sm font-bold uppercase">
            {leagueStoryLabels(locale).label}
          </h2>
          <p className="mt-2 text-lg">{story.join(" ")}</p>
          <p className="mt-2 text-sm text-neutral-600">{leagueStoryLabels(locale).note}</p>
        </section>
      )}
      <div className="mt-10 grid gap-12 lg:grid-cols-2">
        <Matches title={text.upcoming} matches={upcoming.slice(0, SHOWN)} league={league} locale={locale} />
        <Matches title={text.results} matches={results.slice(0, SHOWN)} league={league} locale={locale} />
      </div>
      <TopStakes matches={open} stakes={stakes} teams={league.teams} locale={locale} />
      {forecast && <SeasonOddsTable forecast={forecast} league={league} locale={locale} />}
      <SeasonOutlook league={league} locale={locale} />
      <Scorers league={league} locale={locale} />
      <section aria-labelledby="bang" className="mt-12">
        <h2 id="bang" className="text-xl font-bold">
          {text.table}
        </h2>
        <Tabs label={text.views.label} labels={[text.views.all, text.views.home, text.views.away]}>
          <Table rows={standings(league.teams, league.matches, league.tiebreakers)} league={league} locale={locale} />
          <Table rows={venueStandings(league.teams, league.matches, "home")} league={league} locale={locale} />
          <Table rows={venueStandings(league.teams, league.matches, "away")} league={league} locale={locale} />
        </Tabs>
        <p className="mt-3 text-sm text-neutral-600">{text.tableNote((league.tiebreakers ?? DEFAULT_ORDER).map((t) => text.tiebreakers[t]).join(locale === "vi" ? ", rồi " : ", then "))} {text.views.venueNote}</p>
      </section>
      <WhatIfSection league={league} now={now} locale={locale} />
      <Strength league={league} locale={locale} />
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
  const keep = new Set(fixtures.map((m) => m.id));
  const slim = league.matches.filter((m) => m.status === "finished" || keep.has(m.id)).map((m) => ({ ...m, slug_vi: "", slug_en: "" }));
  const day = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { weekday: "short", day: "numeric", month: "numeric", timeZone: locale === "vi" ? "Asia/Ho_Chi_Minh" : "Europe/London" });
  return (
    <WhatIf teams={league.teams.map((t) => ({ id: t.id, slug: t.slug, name: t.name, short_name: t.short_name }))} matches={slim} fixtures={fixtures.map((m) => m.id)}
      tiebreakers={league.tiebreakers} dates={Object.fromEntries(fixtures.map((m) => [m.id, day.format(new Date(m.kickoff_at))]))} locale={locale} />
  );
}

function Table({ rows, league, locale }: { rows: (Omit<Standing, "form"> & { form?: Result[] })[]; league: League; locale: Locale }) {
  const withForm = rows.some((r) => r.form);
  const { columns: c } = footballText(locale);
  const wide = "hidden px-2 text-right sm:table-cell";
  return (
    <table className="mt-4 w-full tabular-nums">
      <thead className="border-b-2 border-neutral-900 text-left text-sm">
        <tr>
          <th scope="col" className="py-2 pr-2">{c.rank}</th>
          <th scope="col" className="w-full py-2">{c.team}</th>
          <th scope="col" className="px-2 text-right">{c.played}</th>
          <th scope="col" className={wide}>{c.won}</th>
          <th scope="col" className={wide}>{c.drawn}</th>
          <th scope="col" className={wide}>{c.lost}</th>
          <th scope="col" className={wide}>{c.goals}</th>
          <th scope="col" className="px-2 text-right whitespace-nowrap">{c.diff}</th>
          <th scope="col" className="px-2 text-right">{c.points}</th>
          {withForm && <th scope="col" className="hidden pl-4 whitespace-nowrap md:table-cell">{c.form}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const team = league.teams.find((t) => t.id === r.team_id)!;
          const diff = r.gf - r.ga;
          return (
            <tr key={r.team_id} className="border-b border-neutral-200">
              <td className="py-2 pr-2">{r.rank}</td>
              <th scope="row" className="text-left font-semibold">
                <Link href={teamPath(locale, team.slug)} className="inline-block py-2 hover:underline">
                  {team.name}
                </Link>
              </th>
              <td className="px-2 text-right">{r.played}</td>
              <td className={wide}>{r.won}</td>
              <td className={wide}>{r.drawn}</td>
              <td className={wide}>{r.lost}</td>
              <td className={`${wide} whitespace-nowrap`}>
                {r.gf}–{r.ga}
              </td>
              <td className="px-2 text-right">{diff > 0 ? `+${diff}` : String(diff).replace("-", "−")}</td>
              <td className="px-2 text-right font-bold">{r.points}</td>
              {r.form && (
                <td className="hidden pl-4 md:table-cell">
                  <Form form={r.form} locale={locale} />
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Badge({ result, locale }: { result: Result; locale: Locale }) {
  const { short, long } = footballText(locale).result[result];
  return (
    <span title={long} className={`inline-grid size-6 place-items-center rounded text-xs font-bold ${RESULT_STYLE[result]}`}>
      <span aria-hidden>{short}</span>
      <span className="sr-only">{long}</span>
    </span>
  );
}

export function Form({ form, locale }: { form: Result[]; locale: Locale }) {
  return (
    <span className="flex gap-1">
      {form.map((r, i) => (
        <Badge key={i} result={r} locale={locale} />
      ))}
    </span>
  );
}

function Matches({ title, matches, league, locale, teamId }: { title: string; matches: Match[]; league: League; locale: Locale; teamId?: number }) {
  const text = footballText(locale);
  const teamName = (id: number) => league.teams.find((t) => t.id === id)!.name;
  const name = (id: number, align: string): ReactNode => {
    const team = league.teams.find((t) => t.id === id)!;
    return id === teamId ? (
      <span className={`inline-flex items-center gap-1.5 font-bold ${align}`}>{crest(team, "sm")}{team.short_name}</span>
    ) : (
      <Link href={teamPath(locale, team.slug)} className={`inline-flex items-center gap-1.5 hover:underline ${align}`}>
        {crest(team, "sm")}{team.short_name}
      </Link>
    );
  };
  return (
    <section>
      <h2 className="text-xl font-bold">{title}</h2>
      {matches.length === 0 && <p className="mt-3">{text.none}</p>}
      <ol className="mt-3 border-t border-neutral-200">
        {matches.map((m) => {
          const result = teamId === undefined ? null : resultFor(teamId, m);
          return (
            <li key={m.id} className="border-b border-neutral-200 py-3">
              <p className="text-sm text-neutral-600">
                <LocalTime iso={m.kickoff_at} confirmed={m.kickoff_confirmed} locale={locale} time={m.status !== "finished"} />
                {m.round && <> · {text.round(m.round)}</>}
              </p>
              <div className="mt-1 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-3">
                {name(m.home_team_id, "text-right")}
                <Link href={matchPath(locale, m)} aria-label={text.matchLink(teamName(m.home_team_id), teamName(m.away_team_id))}
                  className="min-w-14 rounded bg-neutral-100 px-2 py-1 text-center font-bold tabular-nums hover:bg-neutral-900 hover:text-white">
                  {m.home_score !== null ? `${m.home_score}–${m.away_score}` : m.status === "scheduled" ? <ByKickoff iso={m.kickoff_at} confirmed={m.kickoff_confirmed} before={text.versus} after={text.awaiting} /> : text.live}
                </Link>
                {name(m.away_team_id, "")}
                {result ? <Badge result={result} locale={locale} /> : <span />}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const findTeam = async (slug: string) => {
  for (const league of await getLeagues()) {
    const team = league.teams.find((t) => t.slug === slug);
    if (team) return { league, team };
  }
  return notFound();
};

export async function teamSlugs(locale: Locale) {
  return (await getLeagues()).flatMap((l) => l.teams).map((t) => ({ locale, slug: t.slug }));
}

/** Tệp lịch thi đấu của đội; `stamp` do nơi gọi đưa vào. */
export async function teamCalendarFile(locale: Locale, slug: string, stamp: number): Promise<string> {
  const { league, team } = await findTeam(slug);
  return teamCalendar(locale, { team, league: nameOf(league, locale), season: league.season, teams: league.teams, matches: league.matches, origin: SITE_URL, stamp });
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
  const { upcoming, results } = schedule(league.matches, team.id);
  const table = standings(league.teams, league.matches, league.tiebreakers);
  const row = table.find((r) => r.team_id === team.id)!;
  const fit = strengthPoints(league.teams, league.matches)?.points.find((p) => p.team_id === team.id);
  const venueRank = (side: "home" | "away") => venueStandings(league.teams, league.matches, side).find((r) => r.team_id === team.id);
  const [homeRow, awayRow] = [venueRank("home"), venueRank("away")];
  const topScorer = rankScorers((await getScorers(league.season_id)).filter((r) => r.team_id === team.id), goalsByTeam(league.matches), 1)[0];
  const next = upcoming.find((m) => m.status === "scheduled");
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
  const ld = teamLd({ name: SITE_NAME, url: SITE_URL }, {
    name: team.name, path: teamPath(locale, team.slug), crest: team.crest, venue: team.venue?.name,
    league: { name: nameOf(league, locale), path: leaguePath(locale, league.key) }, home: { name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` },
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <p className="text-sm">
        <Link href={leaguePath(locale, league.key)} className="font-semibold hover:underline">
          {nameOf(league, locale)}
        </Link>
      </p>
      <h1 className="mt-1 text-4xl font-bold">{team.name}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-lg">
        <p>{text.position(row.rank, row.points, row.played)}</p>
        <Form form={row.form} locale={locale} />
      </div>
      <FavouriteButton slug={team.slug} locale={locale} />
      <p className="mt-2">
        {/* Tệp tải về, không phải trang: dùng thẻ a thường để Next.js không tải trước. */}
        <a href={calendarPath(locale, team.slug)} className="underline hover:no-underline">
          {calendarLinkText(locale)}
        </a>
      </p>
      {team.founded && <p className="mt-2 text-neutral-600">{text.founded(team.founded)}</p>}
      {team.venue && <p className="mt-2 text-neutral-600">{text.venue(team.venue.name, team.venue.capacity === null ? null : team.venue.capacity.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB"))}</p>}
      {story.length > 1 && (
        <section aria-labelledby="tom-tat-doi" className="mt-8 max-w-3xl border-l-4 border-neutral-900 pl-4">
          <h2 id="tom-tat-doi" className="text-sm font-bold uppercase">
            {teamStoryLabels(locale).label}
          </h2>
          <p className="mt-2 text-lg">{story.join(" ")}</p>
          <p className="mt-2 text-sm text-neutral-600">{teamStoryLabels(locale).note}</p>
        </section>
      )}
      <TeamProfile league={league} teamId={team.id} locale={locale} />
      <ArticlesAbout locale={locale} about={{ team_id: team.id }} name={team.name} />
      <div className="mt-10 grid gap-12 lg:grid-cols-2">
        <Matches title={text.upcoming} matches={upcoming.slice(0, 5)} league={league} locale={locale} teamId={team.id} />
        <Matches title={text.results} matches={results.slice(0, 5)} league={league} locale={locale} teamId={team.id} />
      </div>
      <RankSection league={league} teamId={team.id} locale={locale} />
      <Strength league={league} locale={locale} teamId={team.id} />
      <TeamIndex league={league} teamId={team.id} locale={locale} />
      <Scorers league={league} locale={locale} teamId={team.id} />
      {squad.length > 0 && <Squad squad={squad} locale={locale} />}
      <Notes league={league} locale={locale} />
    </>
  );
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
  const columns = footballText(locale).season.columns;
  const zones = league.zones.flatMap((z): RankZone[] => (z.key === "top4" ? [{ from: 1, to: z.to, label: columns.top4, tone: "up" }] : z.key === "relegation" ? [{ from: z.from, to: z.to, label: columns.relegation, tone: "down" }] : []));
  const band = europeBand(league.europe);
  if (band) zones.push({ ...band, label: europeLabel(locale), tone: "mid" });
  const note = europeNote(locale, league.europe, league.conference_by_league_cup);
  return (
    <section aria-labelledby="vi-tri" className="mt-12 max-w-3xl">
      <h2 id="vi-tri" className="text-xl font-bold">{text.title}</h2>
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
          <details className="mt-3 max-w-xl">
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
  const row = (l: (typeof lines)[number]) => {
    const team = league.teams.find((t) => t.id === l.team_id);
    const penalties = l.open_play === null ? 0 : l.goals - l.open_play;
    return (
      <tr key={l.slug} className="border-b border-neutral-200">
        <td className="py-2 pr-3 tabular-nums text-neutral-600">{l.rank}</td>
        <th scope="row" className="py-2 pr-3 text-left font-semibold">
          <Link href={athletePath(locale, l.slug)} className="hover:underline">{l.name}</Link>
          {teamId === undefined && team && (
            <span className="block text-sm font-normal text-neutral-600">
              <Link href={teamPath(locale, team.slug)} className="hover:underline">{team.short_name ?? team.name}</Link>
            </span>
          )}
        </th>
        <td className="w-2/5 py-2 pr-3">
          <span className="flex items-center gap-2" title={text.bar(l.goals, penalties || null)}>
            <span className="w-6 shrink-0 text-right font-bold tabular-nums">{l.goals}</span>
            <span className="flex h-3 flex-1 gap-0.5" aria-hidden="true">
              <span className="rounded-r-sm bg-neutral-900" style={{ width: `${((l.goals - penalties) / top) * 100}%` }} />
              {penalties > 0 && <span className="rounded-r-sm bg-neutral-400" style={{ width: `${(penalties / top) * 100}%` }} />}
            </span>
            <span className="sr-only">{text.bar(l.goals, penalties || null)}</span>
          </span>
        </td>
        <td className="py-2 pr-3 text-right tabular-nums">{l.played}</td>
        <td className="py-2 pr-3 text-right tabular-nums">{l.per_match === null ? "–" : l.per_match.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        <td className={`py-2 text-right tabular-nums ${showLast ? "pr-3" : ""}`}>{pct(l.team_share)}</td>
        {showLast && <td className="py-2 text-right tabular-nums text-neutral-600">{last.has(l.slug) ? text.lastCell(last.get(l.slug)!.goals, last.get(l.slug)!.played) : "–"}</td>}
      </tr>
    );
  };
  const head = (
    <thead>
      <tr className="border-b-2 border-neutral-900 text-sm">
        <th scope="col" className="py-2 pr-3 text-left font-bold">#</th>
        <th scope="col" className="py-2 pr-3 text-left font-bold">{text.player}</th>
        <th scope="col" className="py-2 pr-3 text-left font-bold">{text.goals}</th>
        <th scope="col" className="py-2 pr-3 text-right font-bold">{text.played}</th>
        <th scope="col" className="py-2 pr-3 text-right font-bold">{text.perMatch}</th>
        <th scope="col" className={`py-2 text-right font-bold ${showLast ? "pr-3" : ""}`}><abbr title={text.shareHelp} className="no-underline">{text.share}</abbr></th>
        {showLast && <th scope="col" className="py-2 text-right font-bold"><abbr title={text.lastHelp} className="no-underline">{text.last(lastSeason)}</abbr></th>}
      </tr>
    </thead>
  );
  const rest = lines.slice(SCORERS_SHOWN);
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="text-xl font-bold">{teamId === undefined ? text.title : text.teamTitle}</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse">
          {head}
          <tbody>{lines.slice(0, SCORERS_SHOWN).map(row)}</tbody>
        </table>
      </div>
      {rest.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer py-2 font-semibold">{text.more(rest.length)}</summary>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse">
              {head}
              <tbody>{rest.map(row)}</tbody>
            </table>
          </div>
        </details>
      )}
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
      <h2 id="doi-hinh" className="text-xl font-bold">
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
  const leagues = await getLeagues();
  if (leagues.length === 0) return null;
  const next = leagues.flatMap((l) => l.teams.flatMap((t) => schedule(l.matches, t.id).upcoming.find((m) => m.status === "scheduled")?.id ?? []));
  const predictions = await getPredictions([...new Set(next)].sort((a, b) => a - b));
  return <MyTeam cards={teamCards(leagues, (id) => predictions.get(id)?.model ?? null, locale)} locale={locale} browse={leaguePath(locale, leagues[0]!.key)} />;
}

/** Thẻ trận ở trang chủ: mỗi trận sắp đá một thẻ, có thanh xác suất khi mô hình đã khoá. Chưa có dữ liệu thì không hiện gì. */
export async function UpcomingCards({ locale }: { locale: Locale }) {
  // Sáu trận gần nhất tính trên mọi giải; mỗi thẻ ghi tên giải của nó.
  const leagues = await getLeagues();
  const matches = leagues.flatMap((l) => schedule(l.matches).upcoming.slice(0, 6)).sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id).slice(0, 6);
  if (matches.length === 0) return null;
  const leagueOf = (m: Match) => leagues.find((l) => l.matches.some((x) => x.id === m.id))!;
  const text = matchText(locale);
  const predictions = await getPredictions(matches.map((m) => m.id));
  const team = (id: number) => leagues.flatMap((l) => l.teams).find((t) => t.id === id)!;
  return (
    <section aria-labelledby="tran-sap-toi" className="mb-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="tran-sap-toi" className="text-2xl font-bold">
          {text.upcomingTitle}
        </h2>
        <Link href={leaguePath(locale, leagueOf(matches[0]!).key)} className="text-sm font-semibold underline">
          {text.allMatches}
        </Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((m) => {
          const names = { home: team(m.home_team_id).short_name, away: team(m.away_team_id).short_name };
          const forecast = predictions.get(m.id)?.model;
          return (
            <li key={m.id}>
              <Link href={matchPath(locale, m)} className="block h-full rounded border border-neutral-300 p-4 hover:border-neutral-900">
                <p className="text-sm text-neutral-600">
                  {nameOf(leagueOf(m), locale)} · <LocalTime iso={m.kickoff_at} confirmed={m.kickoff_confirmed} locale={locale} />
                </p>
                <p className="mt-1 text-lg font-bold">{text.title(names)}</p>
                <div className="mt-3">
                  {forecast ? <ProbabilityBar p={forecast} names={names} locale={locale} /> : <p className="text-sm text-neutral-600">{text.modelPending}</p>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <p lang="en" className="mt-3 text-sm text-neutral-600">
        {leagues[0]!.attribution}.
      </p>
    </section>
  );
}

/** Một ô xác suất: số và một vạch mảnh để nhìn lướt cũng so được. Dưới 1% thì ghi "<1%", bằng 0 thì để trống. */
function Chance({ p, tone }: { p: number; tone: string }) {
  const label = p === 0 ? "–" : p < 0.01 ? "<1%" : p > 0.99 && p < 1 ? ">99%" : `${Math.round(p * 100)}%`;
  return (
    <td className="px-2 py-2 text-right">
      <span className={p === 0 ? "text-neutral-400" : p >= 0.1 ? "font-bold" : ""}>{label}</span>
      <span className="mt-1 block h-1 rounded bg-neutral-100" aria-hidden>
        <span className={`ml-auto block h-1 rounded ${tone}`} style={{ width: `${Math.round(p * 100)}%` }} />
      </span>
    </td>
  );
}

async function SeasonOddsTable({ forecast, league, locale }: { forecast: SeasonForecast; league: League; locale: Locale }) {
  const { season: text, columns } = footballText(locale);
  const number = (x: number, digits = 0) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const rows = [...forecast.teams].sort((a, b) => (b.mean_points ?? 0) - (a.mean_points ?? 0));
  const names = new Map(league.teams.map((t) => [t.id, t.name]));
  // Mỗi biểu đồ theo năm đội đang có xác suất cao nhất; đội dưới 1% không đáng một đường.
  const leaders = (kind: "title" | "relegation") => [...forecast.teams].filter((t) => t[kind] >= 0.01).sort((a, b) => b[kind] - a[kind]).slice(0, SERIES_COLORS.length).map((t) => t.team_id);
  const races = await Promise.all((["title", "relegation"] as const).map(async (kind) => ({ kind, race: buildRace(await getSeasonTrend(league.season_id, kind, leaders(kind)), names) })));
  const backfilled = races.map((r) => r.race?.backfilled_until).find(Boolean);
  return (
    <section aria-labelledby="ca-mua" className="mt-12">
      <h2 id="ca-mua" className="text-xl font-bold">
        {text.title}
      </h2>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.intro(number(forecast.iterations))}</p>
      <table className="mt-4 w-full max-w-3xl tabular-nums">
        <thead className="border-b-2 border-neutral-900 text-left text-sm">
          <tr>
            <th scope="col" className="w-full py-2">{columns.team}</th>
            <th scope="col" className="hidden px-2 text-right whitespace-nowrap sm:table-cell">{text.columns.expected}</th>
            <th scope="col" className="min-w-16 px-2 text-right whitespace-nowrap">{text.columns.title}</th>
            <th scope="col" className="min-w-16 px-2 text-right whitespace-nowrap">{text.columns.top4}</th>
            <th scope="col" className="min-w-16 px-2 text-right whitespace-nowrap">{text.columns.relegation}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const team = league.teams.find((t) => t.id === r.team_id);
            return team && (
              <tr key={r.team_id} className="border-b border-neutral-200">
                <th scope="row" className="text-left font-semibold">
                  <Link href={teamPath(locale, team.slug)} className="inline-block py-2 hover:underline">
                    {team.name}
                  </Link>
                </th>
                <td className="hidden px-2 text-right sm:table-cell">{r.mean_points === null ? "–" : number(r.mean_points, 1)}</td>
                <Chance p={r.title} tone="bg-neutral-900" />
                <Chance p={r.top4} tone="bg-neutral-500" />
                <Chance p={r.relegation} tone="bg-red-700" />
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">
        {text.note} {text.updated}: <LocalTime iso={forecast.as_of} locale={locale} />.{" "}
        <Link href={`${methodPath(locale)}#${methodText(locale).sections[3]!.id}`} className="underline">
          {methodText(locale).link}
        </Link>
      </p>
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
    </section>
  );
}
