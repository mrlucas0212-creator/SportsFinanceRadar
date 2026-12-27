import type { Metadata } from "next";
import Link from "@/components/Link";
import { LocalTime } from "@/components/LocalTime";
import { CORRECTIONS_LIMIT, getCorrections } from "@/lib/corrections";
import { EVENTS, correctionsAlternates, correctionsPath, correctionsText, eventOf, score, tally } from "@/lib/corrections-view";
import { getChampionsLeague, getLeagues } from "@/lib/football";
import type { Locale } from "@/lib/i18n";
import { matchPath } from "@/lib/match-view";
import { scoreboardPath } from "@/lib/scoreboard-view";
import { breadcrumbLd } from "@/lib/schema";
import { SEARCH_TEXT } from "@/lib/search";
import { jsonLd } from "@/lib/text";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { pageMeta } from "@/lib/social";

export function correctionsMetadata(locale: Locale): Metadata {
  const text = correctionsText(locale);
  return pageMeta(locale, text.title, text.description, correctionsAlternates(locale));
}

export async function CorrectionsView({ locale }: { locale: Locale }) {
  const text = correctionsText(locale);
  const [rows, leagues, cup] = await Promise.all([getCorrections(), getLeagues(), getChampionsLeague()]);
  const all = [...leagues, ...(cup ? [cup] : [])];
  const matches = new Map(all.flatMap((l) => l.matches.map((m) => [m.id, m] as const)));
  const teams = new Map(all.flatMap((l) => l.teams.map((t) => [t.id, t] as const)));
  const counts = tally(rows);
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, [{ name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, { name: text.title, path: correctionsPath(locale) }]) }) }} />
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 max-w-3xl text-lg">{text.intro}</p>
      <p className="mt-3 max-w-3xl">
        {text.why} <Link href={scoreboardPath(locale)} className="underline">{text.scoreboard}</Link>
      </p>
      {rows.length === 0 ? (
        <p className="mt-8 max-w-3xl border border-neutral-300 p-4">{text.empty}</p>
      ) : (
        <>
          <dl className="mt-8 grid max-w-3xl grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            {EVENTS.map((e) => (
              <div key={e} className="border-t-2 border-neutral-900 pt-2">
                <dd className="text-3xl font-bold tabular-nums">{counts[e]}</dd>
                <dt className="text-sm text-neutral-600">{text.count[e]}</dt>
              </div>
            ))}
          </dl>
          {rows.length === CORRECTIONS_LIMIT && <p className="mt-4 text-sm text-neutral-600">{text.limited(rows.length)}</p>}
          <ol className="mt-8 max-w-3xl border-t border-neutral-300">
            {rows.map((r) => {
              const m = matches.get(r.match_id), e = eventOf(r), status = text.status[r.new_status] ?? r.new_status;
              const before = score(r.old_home_score, r.old_away_score), after = score(r.new_home_score, r.new_away_score);
              const name = (id: number) => teams.get(id)?.short_name ?? "?";
              return (
                <li key={r.id} className="grid gap-x-6 gap-y-1 border-b border-neutral-300 py-3 sm:grid-cols-[11rem_1fr]">
                  <p className="text-sm text-neutral-600"><LocalTime iso={r.changed_at} locale={locale} /></p>
                  <div>
                    <p className="font-bold">
                      {m ? <Link href={matchPath(locale, m)} className="underline">{name(m.home_team_id)} – {name(m.away_team_id)}</Link> : text.unknownMatch}
                      <span className="font-normal text-neutral-600"> · {text.event[e]}</span>
                    </p>
                    <p className="mt-1">
                      {e === "score" && text.detail.score(before, after)}
                      {e === "withdrawn" && text.detail.withdrawn(before, status)}
                      {e === "withdrawn" && m?.status === "finished" && score(m.home_score, m.away_score) && <> {text.detail.now(score(m.home_score, m.away_score)!)}</>}
                      {e === "kept" && text.detail.kept(before, status)}
                      {e === "moved" && <>{text.detail.moved} <LocalTime iso={r.old_kickoff_at} locale={locale} /> {text.detail.to} <LocalTime iso={r.new_kickoff_at} locale={locale} />.</>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </article>
  );
}
