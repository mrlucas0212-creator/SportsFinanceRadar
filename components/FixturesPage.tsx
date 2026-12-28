import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Notes } from "@/components/Football";
import Link from "@/components/Link";
import { SeasonFixtures } from "@/components/SeasonFixtures";
import { getLeague } from "@/lib/football";
import { alternatesOf } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { leagueInfo, leaguePath, type LeagueKey } from "@/lib/leagues";
import { MATCHES } from "@/lib/match-view";
import { breadcrumbLd } from "@/lib/schema";
import { SEARCH_TEXT } from "@/lib/search";
import { currentRound, FIXTURES_TEXT, fixturesPath, packFixture, roundId, roundsOf } from "@/lib/season-fixtures";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { social } from "@/lib/social";
import { jsonLd } from "@/lib/text";

const load = async (key: LeagueKey) => {
  const league = await getLeague(key);
  return league ? { league, rounds: roundsOf(league.matches), done: league.matches.filter((m) => m.status === "finished" && m.home_score !== null).length } : notFound();
};

export async function fixturesMetadata(locale: Locale, key: LeagueKey): Promise<Metadata> {
  const { league, done } = await load(key);
  const text = FIXTURES_TEXT[locale], name = leagueInfo(key).name[locale];
  const page = { title: text.title(name, league.season), description: text.description(name, league.season, league.matches.length, done), path: fixturesPath(locale, key) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, (l) => fixturesPath(l, key)), ...social(locale, page, { league: key }) };
}

/** Mọi trận của mùa theo vòng. Trang giải chỉ hiện hai mươi trận, nên đây là lối vào của các trang trận còn lại. */
export async function FixturesView({ locale, leagueKey }: { locale: Locale; leagueKey: LeagueKey }) {
  const { league, rounds, done } = await load(leagueKey);
  const text = FIXTURES_TEXT[locale], name = leagueInfo(leagueKey).name[locale];
  const now = currentRound(rounds, new Date().getTime());
  const crumbs = [{ name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, { name, path: leaguePath(locale, leagueKey) }, { name: text.crumb, path: fixturesPath(locale, leagueKey) }];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, crumbs) }) }} />
      <p className="text-sm">
        <Link href={leaguePath(locale, leagueKey)} className="inline-flex min-h-11 items-center font-semibold hover:underline">{name}</Link>
      </p>
      <h1 className="text-3xl font-bold">{text.title(name, league.season)}</h1>
      <p className="mt-3 text-lg">{text.intro(league.matches.length, done)}</p>
      <SeasonFixtures locale={locale} base={MATCHES[locale]} current={now === null ? null : roundId(locale, now)}
        teams={league.teams.map((t) => ({ id: t.id, slug: t.slug, name: t.short_name, full: t.name }))}
        words={{ rounds: text.rounds, next: now === null ? null : text.next(now), team: text.team, all: text.all, param: text.param, tbc: text.tbc, postponed: text.postponed, cancelled: text.cancelled, waiting: text.waiting, live: text.live }}
        rounds={rounds.map((r) => ({
          id: roundId(locale, r.round), short: r.round ?? "…", title: r.round === null ? text.other : text.round(r.round), note: text.done(r.done, r.matches.length), rows: r.matches.map((m) => packFixture(locale, m)),
        }))} />
      <Notes league={league} locale={locale} />
    </>
  );
}
