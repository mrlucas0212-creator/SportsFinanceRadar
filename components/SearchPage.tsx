import type { Metadata } from "next";
import Link from "@/components/Link";
import { crest } from "@/components/Crest";
import { SearchBox } from "@/components/SearchBox";
import { leagueAliases, teamAliases } from "@/lib/aliases";
import { athletePath, athleteText } from "@/lib/athlete-text";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { fanPath, fanText } from "@/lib/fan-text";
import { getChampionsLeague, getLeagues } from "@/lib/football";
import { teamPath } from "@/lib/football-view";
import { glossaryPath, glossaryText, TERMS } from "@/lib/glossary";
import type { Locale } from "@/lib/i18n";
import { financePath } from "@/lib/indicator-view";
import { getIndicators } from "@/lib/indicators";
import { INFO_PAGES, infoPath, infoText } from "@/lib/info-text";
import { CUP_EMBLEM, leagueInfo, leaguePath } from "@/lib/leagues";
import { methodPath, methodText } from "@/lib/method-text";
import { scoreboardPath, scoreboardText } from "@/lib/scoreboard-view";
import { getArticles } from "@/lib/articles";
import { getKnowledge } from "@/lib/kb";
import { kbPath } from "@/lib/kb-view";
import { articlePath } from "@/lib/article-view";
import { searchAlternates, SEARCH_TEXT, type SearchItem } from "@/lib/search";
import { pageMeta } from "@/lib/social";

export function searchMetadata(locale: Locale): Metadata {
  const text = SEARCH_TEXT[locale];
  // Trang công cụ, không có nội dung riêng: không vào chỉ mục, nhưng vẫn cho đi theo liên kết.
  return { ...pageMeta(locale, text.title, text.description, searchAlternates(locale)), robots: { index: false, follow: true } };
}

/** Trang Tìm kiếm kiêm "khám phá": ô tìm, rồi mọi giải theo quốc gia và các trang còn lại. */
export async function SearchPage({ locale }: { locale: Locale }) {
  const text = SEARCH_TEXT[locale];
  const [leagues, cup, indicators, articles, knowledge] = await Promise.all([getLeagues(), getChampionsLeague(), getIndicators(), getArticles(locale, 300), getKnowledge(locale)]);
  const items: SearchItem[] = [];
  if (cup) items.push({ kind: "league", name: CUP_NAME, aliases: leagueAliases("champions-league"), href: CUP_PATH(locale), crest: CUP_EMBLEM });
  for (const l of leagues) {
    const info = leagueInfo(l.key);
    items.push({ kind: "league", name: info.name[locale], aliases: [info.country[locale], ...leagueAliases(l.key)], sub: info.country[locale], href: leaguePath(locale, l.key), crest: info.emblem });
  }
  const seen = new Set<string>();
  for (const l of leagues) {
    for (const team of l.teams) {
      if (seen.has(team.slug)) continue;
      seen.add(team.slug);
      items.push({ kind: "team", name: team.name, aliases: [team.short_name, ...(team.code ? [team.code] : []), ...teamAliases(team.slug)], sub: leagueInfo(l.key).name[locale], href: teamPath(locale, team.slug), crest: team.crest, code: team.code });
    }
  }
  for (const { indicator: i } of indicators) items.push({ kind: "series", name: locale === "vi" ? i.name_vi : i.name_en, href: financePath(locale, i) });
  // Thuật ngữ và bài viết tìm được cả theo nội dung: gõ "sân nhà" ra thuật ngữ và bài có nhắc tới nó, không chỉ mục có đúng tên đó.
  for (const term of TERMS) items.push({ kind: "term", name: term[locale].term, sub: term[locale].short, text: [term[locale].short, ...term[locale].body].join(" "), href: glossaryPath(locale, term) });
  for (const e of knowledge) items.push({ kind: "knowledge", name: e.title, sub: text.kind.knowledge, text: `${e.tags.join(" ")} ${e.body}`, href: kbPath(locale, e.slug) });
  for (const a of articles) items.push({ kind: "article", name: a.title, sub: `${text.kind.article} · ${a.summary}`, text: a.summary, href: articlePath(locale, a.slug) });

  const countries = [...new Set(leagues.map((l) => leagueInfo(l.key).country[locale]))];
  const more = [
    { href: athletePath(locale), label: athleteText(locale).title },
    { href: fanPath(locale), label: fanText(locale).title },
    { href: scoreboardPath(locale), label: scoreboardText(locale).title },
    { href: methodPath(locale), label: methodText(locale).link },
    { href: glossaryPath(locale), label: glossaryText(locale).title },
    ...INFO_PAGES.map((page) => ({ href: infoPath(page, locale), label: infoText(page, locale).link })),
  ];
  const row = "flex min-h-12 items-center gap-3 rounded-lg px-2 hover:bg-neutral-50";
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-2xl font-semibold">{text.title}</h1>
      <div className="mt-4">
        <SearchBox items={items} locale={locale} />
      </div>
      <section aria-labelledby="all-leagues" className="mt-8">
        <h2 id="all-leagues" className="font-display text-lg font-semibold">{text.leagues}</h2>
        {cup && (
          <Link href={CUP_PATH(locale)} className={`${row} mt-2 font-semibold`}>
            {crest({ crest: CUP_EMBLEM }, "md", true)}
            {CUP_NAME}
          </Link>
        )}
        {countries.map((country) => (
          <div key={country} className="mt-3">
            <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-neutral-600">{country}</h3>
            <ul>
              {leagues.filter((l) => leagueInfo(l.key).country[locale] === country).map((l) => (
                <li key={l.key}>
                  <Link href={leaguePath(locale, l.key)} className={`${row} font-semibold`}>
                    {crest({ crest: leagueInfo(l.key).emblem }, "md", true)}
                    {leagueInfo(l.key).name[locale]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section aria-labelledby="more" className="mt-8">
        <h2 id="more" className="font-display text-lg font-semibold">{text.more}</h2>
        <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2">
          {more.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className={row}>{m.label}</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
