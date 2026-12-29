import { questionSlugs } from "@/components/Questions";
import { questionPath } from "@/lib/question-view";
import { getQuestions } from "@/lib/questions";
import type { MetadataRoute } from "next";
import { athletePath } from "@/lib/athlete-text";
import { fanPath } from "@/lib/fan-text";
import { hasEuropeIndex } from "@/components/EuropeIndex";
import { CUP_PATH } from "@/lib/cup-view";
import { INDEX_PATH } from "@/lib/index-view";
import { getChampionsLeague, getLeagues } from "@/lib/football";
import { leaguePath, teamPath } from "@/lib/football-view";
import { matchPath } from "@/lib/match-view";
import { fixturesPath } from "@/lib/season-fixtures";
import { INFO_PAGES, infoPath } from "@/lib/info-text";
import { glossaryPath, TERMS } from "@/lib/glossary";
import { methodPath } from "@/lib/method-text";
import { scoreboardPath } from "@/lib/scoreboard-view";
import { correctionsPath } from "@/lib/corrections-view";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n";
import { financeAlternates, financePath } from "@/lib/indicator-view";
import { getIndicators } from "@/lib/indicators";
import { getCategories, getPosts } from "@/lib/posts";
import { articlePath, authorPath } from "@/lib/article-view";
import { getArticles, getAuthors } from "@/lib/articles";
import { getKnowledge } from "@/lib/kb";
import { kbEntryAlternates, kbPath, type KbEntry } from "@/lib/kb-view";
import { ATHLETES, athleteSlug } from "@/packages/mystic/sports/athletes";
import { SITE_URL } from "@/lib/site";
import { getSportLeagues } from "@/lib/sports-data";
import { sportPath } from "@/lib/sports";

export const revalidate = 300;

/** Bản mỗi ngôn ngữ, thêm `x-default` trỏ về bản tiếng Việt như thẻ trong trang. */
const langs = (url: (l: Locale) => string) => ({ ...Object.fromEntries(LOCALES.map((l) => [l, url(l)])), "x-default": url(DEFAULT_LOCALE) });

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Supabase trả tối đa 1.000 dòng mỗi lượt; vượt số này thì cần chia trang sitemap.
  const [categories, posts, indicators, leagues, cup, europe, authors, questions, ...articles] = await Promise.all([
    getCategories(), getPosts({ limit: 1000 }), getIndicators(), getLeagues(), getChampionsLeague(), hasEuropeIndex(), getAuthors(), getQuestions(), ...LOCALES.map((l) => getArticles(l, 1000)),
  ]);
  const knowledge: KbEntry[][] = await Promise.all(LOCALES.map((l) => getKnowledge(l)));
  const sports = await getSportLeagues();
  const shown = new Set((await questionSlugs("vi")).map((x) => x.slug));
  // Bài có cấu trúc: mỗi ngôn ngữ một danh sách riêng; ngôn ngữ chưa có bài thì chưa đưa trang danh sách và trang tác giả vào.
  const written = LOCALES.flatMap((l, i) => {
    const list = (articles[i] ?? []).filter((a) => !a.noindex);
    if (list.length === 0) return [];
    const by = new Set(list.map((a) => a.author.slug));
    return [
      { url: `${SITE_URL}${articlePath(l)}`, lastModified: list[0]!.updated_at },
      ...list.map((a) => ({ url: `${SITE_URL}${articlePath(l, a.slug)}`, lastModified: a.updated_at })),
      ...authors.filter((a) => by.has(a.slug)).map((a) => ({ url: `${SITE_URL}${authorPath(l, a.slug)}` })),
    ];
  });
  return [
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}/${l}`,
      alternates: { languages: langs((x) => `${SITE_URL}/${x}`) },
    })),
    ...LOCALES.flatMap((l) =>
      [undefined, ...indicators.map((x) => x.indicator)].map((i) => ({
        url: `${SITE_URL}${financePath(l, i)}`,
        alternates: { languages: langs((x) => `${SITE_URL}${financeAlternates(x, i).canonical}`) },
      })),
    ),
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}${methodPath(l)}`,
      alternates: { languages: langs((x) => `${SITE_URL}${methodPath(x)}`) },
    })),
    ...[undefined, ...TERMS].flatMap((term) =>
      LOCALES.map((l) => ({
        url: `${SITE_URL}${glossaryPath(l, term)}`,
        alternates: { languages: langs((x) => `${SITE_URL}${glossaryPath(x, term)}`) },
      })),
    ),
    // Trang Kiến thức: chỉ khi ngôn ngữ đó đã có mục; mục nào có bản ngôn ngữ kia đang đăng thì khai kèm.
    ...LOCALES.flatMap((l, i) => {
      const list = knowledge[i] ?? [];
      return list.length === 0 ? [] : [{ url: `${SITE_URL}${kbPath(l)}` }, ...list.map((e) => {
        const { languages } = kbEntryAlternates(e, new Set((knowledge[1 - i] ?? []).map((x) => x.slug)));
        return { url: `${SITE_URL}${kbPath(l, e.slug)}`, lastModified: e.updated_at, ...(languages ? { alternates: { languages: Object.fromEntries(Object.entries(languages).map(([k, v]) => [k, `${SITE_URL}${v}`])) } } : {}) };
      })];
    }),
    // Trang dự báo chỉ có khi giải của câu hỏi đang có số liệu; `questionSlugs` đã lọc đúng như trang.
    ...(shown.size > 0 ? [undefined, ...questions.filter((q) => shown.has(q.slug.vi))] : []).flatMap((q) =>
      LOCALES.map((l) => ({
        url: `${SITE_URL}${questionPath(l, q)}`,
        alternates: { languages: langs((x) => `${SITE_URL}${questionPath(x, q)}`) },
      })),
    ),
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}${scoreboardPath(l)}`,
      alternates: { languages: langs((x) => `${SITE_URL}${scoreboardPath(x)}`) },
    })),
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}${correctionsPath(l)}`,
      alternates: { languages: langs((x) => `${SITE_URL}${correctionsPath(x)}`) },
    })),
    ...INFO_PAGES.flatMap((page) =>
      LOCALES.map((l) => ({
        url: `${SITE_URL}${infoPath(page, l)}`,
        alternates: { languages: langs((x) => `${SITE_URL}${infoPath(page, x)}`) },
      })),
    ),
    ...LOCALES.map((l) => ({
      url: `${SITE_URL}${fanPath(l)}`,
      alternates: { languages: langs((x) => `${SITE_URL}${fanPath(x)}`) },
    })),
    ...LOCALES.flatMap((l) =>
      // Chỉ vận động viên có hồ sơ riêng; cầu thủ trong danh sách đội để `noindex` cho tới khi có số liệu riêng.
      [undefined, ...ATHLETES.map(athleteSlug)].map((slug) => ({
        url: `${SITE_URL}${athletePath(l, slug)}`,
        alternates: { languages: langs((x) => `${SITE_URL}${athletePath(x, slug)}`) },
      })),
    ),
    ...leagues.flatMap((league) => [...(league === leagues[0] && cup ? [CUP_PATH, ...cup.matches.map((m) => (l: Locale) => matchPath(l, m))] : []), ...(league === leagues[0] && europe ? [INDEX_PATH] : []), (l: Locale) => leaguePath(l, league.key), (l: Locale) => fixturesPath(l, league.key), ...league.teams.map((team) => (l: Locale) => teamPath(l, team.slug)), ...league.matches.map((m) => (l: Locale) => matchPath(l, m))]).flatMap((path) =>
      LOCALES.map((l) => ({ url: `${SITE_URL}${path(l)}`, alternates: { languages: langs((x) => `${SITE_URL}${path(x)}`) } })),
    ),
    ...(sports.length === 0 ? [] : [(l: Locale) => sportPath(l), ...[...new Set(sports.map((x) => x.sport))].map((k) => (l: Locale) => sportPath(l, k)), ...sports.map((x) => (l: Locale) => sportPath(l, x.sport, x.slug))]).flatMap((path) =>
      LOCALES.map((l) => ({ url: `${SITE_URL}${path(l)}`, alternates: { languages: langs((x) => `${SITE_URL}${path(x)}`) } })),
    ),
    // Chuyên mục chưa có bài thì chưa đưa vào.
    ...categories.filter((c) => posts.some((p) => p.category.slug === c.slug)).map((c) => ({ url: `${SITE_URL}/vi/chuyen-muc/${c.slug}` })),
    ...posts.map((p) => ({ url: `${SITE_URL}/vi/tin-tuc/${p.slug}`, lastModified: p.updated_at })),
    ...written,
  ];
}
