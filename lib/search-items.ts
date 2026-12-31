import "server-only";
import { leagueAliases, teamAliases } from "./aliases";
import { articlePath } from "./article-view";
import { getArticles } from "./articles";
import { CUP_NAME, CUP_PATH } from "./cup-view";
import { getChampionsLeague, getLeagues } from "./football";
import { teamPath } from "./football-view";
import { glossaryPath, TERMS } from "./glossary";
import type { Locale } from "./i18n";
import { financePath } from "./indicator-view";
import { getIndicators } from "./indicators";
import { getKnowledge } from "./kb";
import { kbPath } from "./kb-view";
import { CUP_EMBLEM, leagueInfo, leaguePath } from "./leagues";
import { SEARCH_TEXT, type SearchItem } from "./search";
import { sportInfo } from "./sports";
import { getSportLeagues, tagOf } from "./sports-data";

/** Mọi thứ tìm được, ghi ra tệp riêng lúc dựng (`searchFile`). Không nhúng vào trang: danh sách dài thêm theo từng bài, trang thì không. */
export async function searchList(locale: Locale): Promise<SearchItem[]> {
  const text = SEARCH_TEXT[locale];
  const [leagues, cup, indicators, articles, knowledge, sports] = await Promise.all([getLeagues(), getChampionsLeague(), getIndicators(), getArticles(locale, 300), getKnowledge(locale), getSportLeagues()]);
  const items: SearchItem[] = [];
  if (cup) items.push({ kind: "league", name: CUP_NAME, aliases: leagueAliases("champions-league"), href: CUP_PATH(locale), crest: CUP_EMBLEM });
  for (const l of leagues) {
    const info = leagueInfo(l.key);
    items.push({ kind: "league", name: info.name[locale], aliases: [info.country[locale], ...leagueAliases(l.key)], sub: info.country[locale], href: leaguePath(locale, l.key), crest: info.emblem });
  }
  // Giải và môn khác: tìm được theo tên giải lẫn tên môn. Giải đã có ở trên thì thôi.
  const named = new Set(items.map((i) => i.name));
  for (const tag of sports.map((l) => tagOf(locale, l))) {
    const sport = sportInfo(tag.sport)!.name[locale];
    if (!named.has(tag.name)) items.push({ kind: "league", name: tag.name, aliases: [sport], sub: sport, href: tag.href, sport: tag.sport });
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
  return items;
}
