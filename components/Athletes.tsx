import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { athleteAlternates, athletePath, athleteText } from "@/lib/athlete-text";
import { fanPath, fanText } from "@/lib/fan-text";
import type { Locale } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { jsonLd } from "@/lib/text";
import { birthSign } from "@/packages/mystic/fallback/can-chi";
import { lifePath } from "@/packages/mystic/fallback/numerology";
import { ATHLETES, athleteSlug, parseDate } from "@/packages/mystic/sports/athletes";
import { ageOn, dayReadings } from "@/packages/mystic/sports/day-reading";

const SPORTS = ["football", "basketball", "tennis", "running"] as const;
const find = (slug: string) => ATHLETES.find((a) => athleteSlug(a) === slug) ?? notFound();

/** Ngày hôm nay theo giờ Việt Nam, để trang VI và EN cùng một "hôm nay". */
function today() {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).split("-").map(Number);
  return { year: year!, month: month!, day: day! };
}

export const athleteSlugs = (locale: Locale) => ATHLETES.map((a) => ({ locale, slug: athleteSlug(a) }));

export function athleteMetadata(locale: Locale, slug?: string): Metadata {
  const text = athleteText(locale);
  if (!slug) return { title: text.title, description: text.intro, alternates: athleteAlternates(locale) };
  const athlete = find(slug);
  return {
    title: athlete.name,
    description: text.description(athlete.name, fanText(locale).sports[athlete.sport], text.date(parseDate(athlete.born))),
    alternates: athleteAlternates(locale, athlete),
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
                  <Link href={athletePath(locale, a)} className="font-bold hover:underline">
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

export function AthleteView({ locale, slug }: { locale: Locale; slug: string }) {
  const athlete = find(slug);
  const text = athleteText(locale);
  const fan = fanText(locale);
  const born = parseDate(athlete.born);
  const now = today();
  const sign = birthSign(born);
  const number = lifePath(born).by_part;
  const wikidata = `https://www.wikidata.org/wiki/${athlete.wikidata}`;
  const facts: [string, React.ReactNode][] = [
    [text.born, text.date(born)],
    [text.age, ageOn(born, now)],
    [text.sport, <span key="sport" className="first-letter:uppercase inline-block">{fan.sports[athlete.sport]}</span>],
    [text.source, <a key="source" href={wikidata} rel="noreferrer" className="underline">Wikidata</a>],
  ];
  const person = { "@context": "https://schema.org", "@type": "Person", name: athlete.name, birthDate: athlete.born, url: `${SITE_URL}${athletePath(locale, athlete)}`, sameAs: wikidata };
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(person) }} />
      <p className="text-sm">
        <Link href={athletePath(locale)} className="font-semibold hover:underline">
          {text.title}
        </Link>
      </p>
      <h1 className="mt-1 text-4xl font-bold">{athlete.name}</h1>

      <section aria-labelledby="so-lieu" className="mt-10">
        <h2 id="so-lieu" className="border-t-2 border-neutral-900 pt-3 text-xl font-bold">
          {text.dataLayer}
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-neutral-600">{label}</dt>
              <dd className="text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-neutral-600">{text.noStats}</p>
      </section>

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
          {dayReadings(born, now, 7).map(({ date, day, relation }, i) => (
            <li key={date.day} className="grid grid-cols-[5.5rem_1fr] gap-x-4 py-2 sm:grid-cols-[5.5rem_12rem_1fr]">
              <span className="font-semibold">{i === 0 ? text.today : text.shortDate(date)}</span>
              <span className="text-neutral-600 max-sm:col-start-2">{text.dayName(day.stem, day.branch, day.branch_index)}</span>
              <span className={`max-sm:col-start-2 ${relation === "none" ? "text-neutral-600" : "font-semibold"}`}>{text.relation[relation]}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-neutral-600">{text.limits}</p>
        <p className="mt-8">
          <Link href={`${fanPath(locale)}?vs=${athleteSlug(athlete)}`} className="inline-block rounded bg-neutral-900 px-5 py-3 font-semibold text-white hover:bg-red-700">
            {text.compare(athlete.name)}
          </Link>
        </p>
      </section>
      <p className="mt-12 text-sm text-neutral-600">
        {fan.disclaimer} {text.unaffiliated}
      </p>
    </article>
  );
}
