"use client";

import Link from "@/components/Link";
import { useFavourite, writeFavourite } from "@/components/Favourite";
import { LocalTime, useZone } from "@/components/LocalTime";
import { athleteText } from "@/lib/athlete-text";
import { fanDay, fanDayText, type FanLeague } from "@/lib/fan-day";
import { fanText } from "@/lib/fan-text";
import type { Locale } from "@/lib/i18n";
import type { SolarDate } from "@/packages/mystic/fallback/numerology";

/** Nối lá số với đội yêu thích. Chỉ hiện sau khi người xem đã nhập ngày sinh; ngày sinh nằm trong bộ nhớ của trang, không được ghi lại. */
export function FanDaySection({ birth, now, leagues, locale }: { birth: SolarDate; now: number; leagues: FanLeague[]; locale: Locale }) {
  const text = fanDayText(locale);
  const mine = useFavourite();
  const zone = useZone();
  if (leagues.length === 0) return null;
  const team = leagues.flatMap((l) => l.teams).find((t) => t.slug === mine);
  const reading = team ? fanDay(birth, team.games, now, zone) : null;
  return (
    <section aria-labelledby="ngay-cua-ban" className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-6">
      <h3 id="ngay-cua-ban" className="text-xl font-bold">{text.title(team?.name ?? (locale === "vi" ? "đội bóng" : "your team"), reading?.today ?? false)}</h3>
      <label htmlFor="doi-cua-fan" className="mt-4 block text-sm font-semibold">{text.pick}</label>
      <select id="doi-cua-fan" value={team?.slug ?? ""} onChange={(e) => writeFavourite(e.target.value || null)} className="mt-1 block h-12 w-full max-w-sm rounded border border-neutral-400 bg-white px-3 text-base">
        <option value="">{text.choose}</option>
        {leagues.map((l) => (
          <optgroup key={l.name} label={l.name}>
            {l.teams.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
          </optgroup>
        ))}
      </select>
      <p className="mt-2 text-sm text-neutral-600">{text.stored}</p>
      {team && !reading && <p className="mt-4">{text.none}</p>}
      {reading && <Reading reading={reading} locale={locale} />}
    </section>
  );
}

function Reading({ reading: { game, day, relation, mine, personal_day }, locale }: { reading: NonNullable<ReturnType<typeof fanDay>>; locale: Locale }) {
  const text = fanDayText(locale);
  const athlete = athleteText(locale);
  const { fit, trip } = text.readings[relation];
  return (
    <>
      <p className="mt-5 font-semibold">{text.versus(game.opponent, game.home)}{game.cup && ` · ${game.cup}`}</p>
      <p className="text-sm text-neutral-600"><LocalTime iso={game.kickoff_at} confirmed={game.confirmed} locale={locale} /></p>
      <p className="mt-3 text-neutral-700">
        {text.dayNote(athlete.dayName(day.stem, day.branch, day.branch_index), athlete.date(game.date))}: {fanText(locale).relation(relation, mine, day.branch_index) ?? text.noLink}.
      </p>
      <dl className="mt-4 grid gap-6 sm:grid-cols-2">
        {([[text.fit, fit], [text.trip, trip]] as const).map(([label, value]) => (
          <div key={label} className="border-t-2 border-neutral-900 pt-3">
            <dt className="font-bold">{label}</dt>
            <dd className="mt-1">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm text-neutral-600">{text.task(personal_day)}</p>
      <p className="mt-1 font-semibold">{text.tasks[personal_day]}</p>
      <p className="mt-5"><Link href={game.href} className="font-semibold underline">{text.facts}</Link></p>
      <p className="mt-2 text-sm text-neutral-600">{text.note}</p>
    </>
  );
}
