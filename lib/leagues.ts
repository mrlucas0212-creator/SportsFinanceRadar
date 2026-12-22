import type { Locale } from "./i18n.ts";

/**
 * Các giải bóng đá trang biết cách hiển thị. `key` trùng `competitions.slug_en` trong cơ sở dữ liệu.
 * Giải chưa được khai báo trong cơ sở dữ liệu (migration chưa chạy) thì trang của giải trả 404 và không hiện trong thanh điều hướng.
 */
export const LEAGUES = [
  { key: "premier-league", slug: { vi: "ngoai-hang-anh", en: "premier-league" }, name: { vi: "Ngoại hạng Anh", en: "Premier League" }, country: { vi: "Anh", en: "England" } },
  { key: "la-liga", slug: { vi: "la-liga", en: "la-liga" }, name: { vi: "La Liga", en: "La Liga" }, country: { vi: "Tây Ban Nha", en: "Spain" } },
  { key: "serie-a", slug: { vi: "serie-a", en: "serie-a" }, name: { vi: "Serie A", en: "Serie A" }, country: { vi: "Ý", en: "Italy" } },
  { key: "bundesliga", slug: { vi: "bundesliga", en: "bundesliga" }, name: { vi: "Bundesliga", en: "Bundesliga" }, country: { vi: "Đức", en: "Germany" } },
  { key: "ligue-1", slug: { vi: "ligue-1", en: "ligue-1" }, name: { vi: "Ligue 1", en: "Ligue 1" }, country: { vi: "Pháp", en: "France" } },
] as const satisfies readonly { key: string; slug: Record<Locale, string>; name: Record<Locale, string>; country: Record<Locale, string> }[];

export type LeagueKey = (typeof LEAGUES)[number]["key"];
export const DEFAULT_LEAGUE: LeagueKey = "premier-league";
export const leagueInfo = (key: LeagueKey) => LEAGUES.find((l) => l.key === key)!;
export const leagueBySlug = (locale: Locale, slug: string) => LEAGUES.find((l) => l.slug[locale] === slug);
export const leaguePath = (locale: Locale, key: LeagueKey = DEFAULT_LEAGUE) => `/${locale}/${leagueInfo(key).slug[locale]}`;
