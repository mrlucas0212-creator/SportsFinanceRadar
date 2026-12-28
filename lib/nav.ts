import { ARTICLE_TEXT, articlePath } from "./article-view.ts";
import { athletePath, athleteText } from "./athlete-text.ts";
import { CUP_NAME, CUP_PATH } from "./cup-view.ts";
import { fanPath, fanText } from "./fan-text.ts";
import { TEAMS } from "./football-view.ts";
import type { Locale } from "./i18n.ts";
import { INDEX_PATH } from "./index-view.ts";
import { financePath } from "./indicator-view.ts";
import { KB_TEXT, kbPath } from "./kb-view.ts";
import { CUP_EMBLEM, isFeatured, leaguePath, LEAGUES } from "./leagues.ts";
import { MATCHES } from "./match-view.ts";
import { QUESTION_TEXT, questionPath } from "./question-view.ts";
import { scoreboardPath, scoreboardText } from "./scoreboard-view.ts";
import { SPORT_TEXT } from "./sport-text.ts";
import { sportPath } from "./sports.ts";

export type NavIcon = "ball" | "chart" | "news" | "finance" | "radar" | "athlete" | "star" | "score" | "book" | "folder" | "more" | "search" | "sports";
export type NavEntry = { href: string; label: string; icon?: NavIcon; /** Biểu trưng giải, thay cho biểu tượng vẽ. */ emblem?: string; /** Đường dẫn khác cũng thuộc mục này. */ also?: string[] };

/** Menu của cả trang, chia sáu nhóm. Bốn nhóm đầu là `main`; cột trái, cột biểu tượng và thanh đáy đều vẽ từ đây. */
export type SiteNav = { main: NavEntry[]; leagues: NavEntry[]; /** Giải chỉ có số liệu, gập lại sau "Giải khác". */ others: NavEntry[]; explore: NavEntry[] };

export const NAV_TEXT = {
  vi: { label: "Menu chính", matches: "Trận đấu", leagues: "Giải đấu", others: "Giải khác", explore: "Khám phá", more: "Thêm", close: "Đóng", skip: "Tới nội dung", search: "Tìm đội, giải, bài viết", searchHint: "Bấm phím / để tìm" },
  en: { label: "Main menu", matches: "Matches", leagues: "Competitions", others: "Other leagues", explore: "Explore", more: "More", close: "Close", skip: "Skip to content", search: "Search teams, leagues, articles", searchHint: "Press / to search" },
} as const satisfies Record<Locale, Record<string, string>>;

/** Mục nào chưa có dữ liệu thì không vào menu: bấm vào chỉ thấy trang trống hoặc 404. */
export type NavFacts = { leagues: ReadonlySet<string>; index: boolean; news: boolean; knowledge: boolean; /** Đã có số liệu đa môn. */ sports?: boolean; categories: readonly { slug: string; name: string }[] };

export function buildNav(locale: Locale, facts: NavFacts): SiteNav {
  const league = (l: (typeof LEAGUES)[number]): NavEntry => ({ href: leaguePath(locale, l.key), label: l.name[locale], emblem: l.emblem });
  const open = LEAGUES.filter((l) => facts.leagues.has(l.key));
  return {
    main: [
      { href: `/${locale}`, label: NAV_TEXT[locale].matches, icon: "ball", also: [MATCHES[locale], TEAMS[locale]] },
      ...(facts.sports ? [{ href: sportPath(locale), label: SPORT_TEXT[locale].title, icon: "sports" as const }] : []),
      ...(facts.leagues.size > 0 ? [{ href: questionPath(locale), label: QUESTION_TEXT[locale].nav, icon: "chart" as const }] : []),
      ...(facts.news ? [{ href: articlePath(locale), label: ARTICLE_TEXT[locale].title, icon: "news" as const }] : []),
      { href: financePath(locale), label: locale === "vi" ? "Tài chính" : "Finance", icon: "finance" },
    ],
    leagues: [
      ...open.filter((l) => isFeatured(l.key)).map(league),
      ...(facts.leagues.has("champions-league") ? [{ href: CUP_PATH(locale), label: CUP_NAME, emblem: CUP_EMBLEM }] : []),
    ],
    others: open.filter((l) => !isFeatured(l.key)).map(league),
    explore: [
      ...(facts.index ? [{ href: INDEX_PATH(locale), label: "Radar Index", icon: "radar" as const }] : []),
      { href: athletePath(locale), label: athleteText(locale).title, icon: "athlete" },
      { href: fanPath(locale), label: fanText(locale).title, icon: "star" },
      { href: scoreboardPath(locale), label: scoreboardText(locale).title, icon: "score" },
      ...(facts.knowledge ? [{ href: kbPath(locale), label: KB_TEXT[locale].title, icon: "book" as const }] : []),
      ...facts.categories.map((c) => ({ href: `/vi/chuyen-muc/${c.slug}`, label: c.name, icon: "folder" as const })),
    ],
  };
}

/** Trang chủ chỉ khớp đúng địa chỉ; mục khác khớp cả trang con. "/vi/la-liga" không khớp "/vi/la-liga-2". */
export function isCurrent(entry: NavEntry, path: string): boolean {
  const under = (root: string) => path === root || path.startsWith(`${root}/`);
  return (entry.href.split("/").length > 2 ? under(entry.href) : path === entry.href) || (entry.also ?? []).some(under);
}
