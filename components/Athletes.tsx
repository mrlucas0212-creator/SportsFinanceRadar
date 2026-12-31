import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { athleteAlternates, athletePath, athleteText } from "@/lib/athlete-text";
import { fanPath, fanText } from "@/lib/fan-text";
import { getPlayer, type PlayerRow } from "@/lib/football";
import { footballText } from "@/lib/football-text";
import { teamPath } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { LEAGUES, leaguePath } from "@/lib/leagues";
import { seasonGoals, type SeasonGoals } from "@/lib/scorers-view";
import { SITE_URL } from "@/lib/site";
import { jsonLd } from "@/lib/text";
import { birthSign } from "@/packages/mystic/fallback/can-chi";
import { lifePath, type SolarDate } from "@/packages/mystic/fallback/numerology";
import { ATHLETES, athleteSlug, parseDate, type Athlete } from "@/packages/mystic/sports/athletes";
import { ageOn, dayReadings, vietnamToday } from "@/packages/mystic/sports/day-reading";

const SPORTS = ["football", "basketball", "tennis", "running"] as const;
type Profile = {
  slug: string;
  name: string;
  sport: Athlete["sport"];
  born: string | null;
  born_source: { name: string; url: string } | null;
  /** Tuổi khi chưa đủ 18. Khi đó `born` là null: không hiện ngày sinh, không xem huyền học cho trẻ vị thành niên. */
  minor_age: number | null;
  /** Có trong danh sách so của Lá số fan. */
  comparable: boolean;
  player: PlayerRow | null;
};
const WIKIDATA = "https://www.wikidata.org/wiki/";

/** Người có trong danh sách Wikidata và cầu thủ trong DB chỉ được coi là một khi trùng cả tên lẫn ngày sinh. */
async function find(slug: string): Promise<Profile> {
  const profile = await load(slug);
  const age = profile.born ? ageOn(parseDate(profile.born), vietnamToday()) : null;
  return age !== null && age < 18 ? { ...profile, born: null, born_source: null, comparable: false, minor_age: age } : profile;
}

async function load(slug: string): Promise<Profile> {
  const athlete = ATHLETES.find((a) => athleteSlug(a) === slug);
  const row = await getPlayer(slug);
  if (athlete) {
    return { slug, name: athlete.name, sport: athlete.sport, born: athlete.born, born_source: { name: "Wikidata", url: WIKIDATA + athlete.wikidata }, comparable: true, minor_age: null,
      player: row?.born === athlete.born ? row : null };
  }
  if (!row) notFound();
  return { slug, name: row.name, sport: "football", born: row.born, comparable: false, minor_age: row.minor_age, player: row,
    born_source: row.born && row.born_source === "football-data-org" ? { name: "football-data.org", url: "https://www.football-data.org" } : null };
}

export const athleteSlugs = (locale: Locale) => ATHLETES.map((a) => ({ locale, slug: athleteSlug(a) }));

export async function athleteMetadata(locale: Locale, slug?: string): Promise<Metadata> {
  const text = athleteText(locale);
  if (!slug) return pageMeta(locale, text.title, text.intro, athleteAlternates(locale));
  const { name, sport, born } = await find(slug);
  return {
    ...pageMeta(locale, name, text.description(name, fanText(locale).sports[sport], born && text.date(parseDate(born))), athleteAlternates(locale, slug)),
    // Cầu thủ chỉ có trong danh sách đội: trang còn mỏng, chưa mời công cụ tìm kiếm lập chỉ mục cho tới khi có số liệu riêng.
    ...(!ATHLETES.some((a) => athleteSlug(a) === slug) && { robots: { index: false, follow: true } }),
  };
}

export function AthleteList({ locale }: { locale: Locale }) {
  const text = athleteText(locale);
  const fan = fanText(locale);
  return (
    <>
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 mb-10 max-w-2xl text-lg">{text.intro}</p>
      {SPORTS.map((sport) => (
        <section key={sport} aria-labelledby={sport} className="mb-10">
          <h2 id={sport} className="mb-2 text-xl font-bold first-letter:uppercase">
            {fan.sports[sport]}
          </h2>
          <ul className="grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
            {ATHLETES.filter((a) => a.sport === sport).map((a) => {
              const sign = birthSign(parseDate(a.born));
              return (
                <li key={a.wikidata} className="border-t border-neutral-200 py-3">
                  <Link href={athletePath(locale, athleteSlug(a))} className="font-bold hover:underline">
                    {a.name}
                  </Link>
                  <p className="text-sm text-neutral-600">
                    {text.date(parseDate(a.born))} · {fan.signName(sign.branch_index, sign.stem, sign.branch)}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

export async function AthleteView({ locale, slug }: { locale: Locale; slug: string }) {
  const profile = await find(slug);
  const text = athleteText(locale);
  const fan = fanText(locale);
  const football = footballText(locale);
  const now = vietnamToday();
  const born = profile.born ? parseDate(profile.born) : null;
  const { player } = profile;
  const facts: [string, React.ReactNode][] = [
    ...(player?.team
      ? [[football.team, <Link key="team" href={teamPath(locale, player.team.slug)} className="underline">{player.team.name}</Link>] as [string, React.ReactNode]]
      : []),
    ...(player?.position ? [[football.role, football.position_one[player.position]] as [string, React.ReactNode]] : []),
    ...(profile.minor_age === null ? [[text.born, born ? text.date(born) : text.unknownBirth] as [string, React.ReactNode]] : []),
    ...(born || profile.minor_age !== null ? [[text.age, born ? ageOn(born, now) : profile.minor_age] as [string, React.ReactNode]] : []),
    [text.sport, <span key="sport" className="inline-block first-letter:uppercase">{fan.sports[profile.sport]}</span>],
    ...(profile.born_source
      ? [[text.source, <a key="source" href={profile.born_source.url} rel="noreferrer" className="underline">{profile.born_source.name}</a>] as [string, React.ReactNode]]
      : []),
  ];
  const person = {
    "@context": "https://schema.org", "@type": "Person", name: profile.name, url: `${SITE_URL}${athletePath(locale, slug)}`,
    ...(profile.born && { birthDate: profile.born }),
    ...(profile.born_source?.url.startsWith(WIKIDATA) && { sameAs: profile.born_source.url }),
    ...(player?.team && { memberOf: { "@type": "SportsTeam", name: player.team.name, url: `${SITE_URL}${teamPath(locale, player.team.slug)}` } }),
  };
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(person) }} />
      <Crumbs locale={locale} trail={[{ name: text.title, path: athletePath(locale) }, { name: profile.name, path: athletePath(locale, slug) }]} />
      <h1 className="mt-1 text-4xl font-bold">{profile.name}</h1>

      <section aria-labelledby="so-lieu" className="mt-10">
        <h2 id="so-lieu" className="border-t-2 border-neutral-900 pt-3 text-xl font-bold">
          {text.dataLayer}
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-neutral-600">{label}</dt>
              <dd className="text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {player && <Goals seasons={player.seasons} locale={locale} />}
        <p className="mt-4 text-sm text-neutral-600">{text.noStats}</p>
      </section>

      {born ? <Mystic profile={profile} born={born} locale={locale} /> : <p className="mt-12">{profile.minor_age === null ? text.noMystic : text.minor}</p>}
      <p className="mt-12 text-sm text-neutral-600">
        {born && fan.disclaimer} {text.unaffiliated}
      </p>
      {player && (
        <p lang="en" className="mt-1 text-sm text-neutral-600">
          {player.attribution}.
        </p>
      )}
    </article>
  );
}

function Goals({ seasons, locale }: { seasons: SeasonGoals[]; locale: Locale }) {
  const text = athleteText(locale).goals;
  const lines = seasonGoals(seasons);
  if (lines.length === 0) return null;
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const top = Math.max(1, ...lines.map((l) => l.goals));
  const taken = lines.find((l) => l.recorded_at)?.recorded_at;
  const cell = "px-2 py-2 text-right tabular-nums";
  return (
    <section aria-labelledby="ban-thang" className="mt-8">
      <h3 id="ban-thang" className="text-lg font-bold">{text.title}</h3>
      <table className="mt-2 w-full max-w-3xl">
        <thead>
          <tr className="border-b-2 border-neutral-900 text-left text-sm">
            <th scope="col" className="py-2 pr-2">{text.season}</th><th scope="col" className="px-2 py-2">{text.goals}</th><th scope="col" className={cell}>{text.played}</th><th scope="col" className={cell}>{text.perMatch}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const info = LEAGUES.find((x) => x.key === l.league);
            return (
              <tr key={`${l.start}${l.league}`} className="border-b border-neutral-200">
                <th scope="row" className="py-2 pr-2 text-left">
                  {l.label}
                  <span className="block text-sm font-normal text-neutral-600">{info && <Link href={leaguePath(locale, info.key)} className="hover:underline">{info.name[locale]}</Link>}{info && l.team && " · "}{l.team?.name}</span>
                </th>
                <td className="w-2/5 px-2 py-2">
                  <span className="flex items-center gap-2"><b className="w-6 text-right font-display text-lg tabular-nums">{l.goals}</b><span aria-hidden="true" className="h-2.5 flex-1"><span className="block h-full rounded-r bg-accent" style={{ width: `${(l.goals / top) * 100}%` }} /></span></span>
                  {l.penalties ? <span className="block pl-8 text-sm text-neutral-600">{text.penalties(l.penalties)}</span> : null}
                </td>
                <td className={cell}>{l.played}</td>
                <td className={cell}>{l.per_match === null ? "–" : l.per_match.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note(taken ? new Date(taken).toLocaleDateString(tag, { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }) : null)}</p>
    </section>
  );
}

function Mystic({ profile, born, locale }: { profile: Profile; born: SolarDate; locale: Locale }) {
  const text = athleteText(locale);
  const fan = fanText(locale);
  const sign = birthSign(born);
  const number = lifePath(born).by_part;
  return (
    <section aria-labelledby="huyen-hoc" className="mt-12">
      <h2 id="huyen-hoc" className="border-t-2 border-neutral-900 pt-3 text-xl font-bold">
        {text.mysticLayer}
      </h2>
      <p className="mt-3 bg-amber-100 px-3 py-2 text-sm">{text.mysticLabel}</p>
      <dl className="mt-6 grid gap-x-12 gap-y-6 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-neutral-600">{text.sign}</dt>
          <dd>
            <p className="text-2xl font-bold">{fan.signName(sign.branch_index, sign.stem, sign.branch)}</p>
            <p className="font-semibold">{fan.napAm(sign.nap_am, sign.element)}</p>
            <p className="mt-1 text-sm text-neutral-600">{fan.tetNote}</p>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-neutral-600">{text.number}</dt>
          <dd>
            <p className="text-2xl font-bold">{number}</p>
            <p className="mt-1 text-sm text-neutral-600">{text.numberNote(number, text.keywords[number]!)}</p>
          </dd>
        </div>
      </dl>

      <h3 className="mt-10 text-lg font-bold">{text.week(sign.branch_index, sign.branch)}</h3>
      <p className="mt-1 max-w-2xl text-sm text-neutral-600">{text.weekNote}</p>
      <ol className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">
        {dayReadings(born, vietnamToday(), 7).map(({ date, day, relation }, i) => (
          <li key={date.day} className="grid grid-cols-[5.5rem_1fr] gap-x-4 py-2 sm:grid-cols-[5.5rem_12rem_1fr]">
            <span className="font-semibold">{i === 0 ? text.today : text.shortDate(date)}</span>
            <span className="text-neutral-600 max-sm:col-start-2">{text.dayName(day.stem, day.branch, day.branch_index)}</span>
            <span className={`max-sm:col-start-2 ${relation === "none" ? "text-neutral-600" : "font-semibold"}`}>{text.relation[relation]}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-neutral-600">{text.limits}</p>
      {profile.comparable && (
        <p className="mt-8">
          <Link href={`${fanPath(locale)}?vs=${profile.slug}`} className="inline-block rounded bg-neutral-900 px-5 py-3 font-semibold text-white hover:bg-accent">
            {text.compare(profile.name)}
          </Link>
        </p>
      )}
    </section>
  );
}
