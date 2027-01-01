import type { Locale } from "./i18n.ts";

/**
 * Các giải bóng đá trang biết cách hiển thị. `key` trùng `competitions.slug_en` trong cơ sở dữ liệu.
 * Giải chưa được khai báo trong cơ sở dữ liệu (migration chưa chạy) thì trang của giải trả 404 và không hiện trong thanh điều hướng.
 */
export const LEAGUES = [
  { key: "premier-league", emblem: "https://crests.football-data.org/PL.png", slug: { vi: "ngoai-hang-anh", en: "premier-league" }, name: { vi: "Ngoại hạng Anh", en: "Premier League" }, country: { vi: "Anh", en: "England" } },
  { key: "la-liga", emblem: "https://crests.football-data.org/laliga.png", slug: { vi: "la-liga", en: "la-liga" }, name: { vi: "La Liga", en: "La Liga" }, country: { vi: "Tây Ban Nha", en: "Spain" } },
  { key: "serie-a", emblem: "https://crests.football-data.org/c111.png", slug: { vi: "serie-a", en: "serie-a" }, name: { vi: "Serie A", en: "Serie A" }, country: { vi: "Ý", en: "Italy" } },
  { key: "bundesliga", emblem: "https://crests.football-data.org/BL1.png", slug: { vi: "bundesliga", en: "bundesliga" }, name: { vi: "Bundesliga", en: "Bundesliga" }, country: { vi: "Đức", en: "Germany" } },
  { key: "ligue-1", emblem: "https://crests.football-data.org/FL1.png", slug: { vi: "ligue-1", en: "ligue-1" }, name: { vi: "Ligue 1", en: "Ligue 1" }, country: { vi: "Pháp", en: "France" } },
  // Mở sau khi kiểm riêng trên giải (`lib/league-backtest.ts`). Chưa có dự báo cả mùa vì điều lệ lên hạng, play-off chưa khai báo.
  { key: "championship", emblem: "https://crests.football-data.org/ELC.png", slug: { vi: "championship", en: "championship" }, name: { vi: "Championship", en: "Championship" }, country: { vi: "Anh", en: "England" } },
  // Giải chỉ số liệu (`model: false`): có bảng, lịch, kết quả; chưa có dự báo. Không lên thanh điều hướng chính.
  { key: "eredivisie", model: false, emblem: "https://crests.football-data.org/ED.png", slug: { vi: "eredivisie", en: "eredivisie" }, name: { vi: "Eredivisie", en: "Eredivisie" }, country: { vi: "Hà Lan", en: "Netherlands" } },
  { key: "primeira-liga", model: false, emblem: "https://crests.football-data.org/PPL.png", slug: { vi: "primeira-liga", en: "primeira-liga" }, name: { vi: "Primeira Liga", en: "Primeira Liga" }, country: { vi: "Bồ Đào Nha", en: "Portugal" } },
  { key: "brasileirao", model: false, emblem: "https://crests.football-data.org/bsa.png", slug: { vi: "brasileirao", en: "brasileirao" }, name: { vi: "Brasileirão", en: "Brasileirão" }, country: { vi: "Brazil", en: "Brazil" } },
] as const satisfies readonly { key: string; /** false: giải chỉ số liệu, Radar AI chưa chạy cho giải này. */ model?: boolean; /** Biểu trưng giải do football-data.org cấp (đã xin phép); chỉ trỏ tới ảnh của nguồn. */ emblem: string; slug: Record<Locale, string>; name: Record<Locale, string>; country: Record<Locale, string> }[];

export type LeagueKey = (typeof LEAGUES)[number]["key"];
export const DEFAULT_LEAGUE: LeagueKey = "premier-league";
export const leagueInfo = (key: LeagueKey) => LEAGUES.find((l) => l.key === key)!;
export const leagueBySlug = (locale: Locale, slug: string) => LEAGUES.find((l) => l.slug[locale] === slug);
export const leaguePath = (locale: Locale, key: LeagueKey = DEFAULT_LEAGUE) => `/${locale}/${leagueInfo(key).slug[locale]}`;

/** Biểu trưng Champions League, cùng nguồn và cùng điều kiện với biểu trưng các giải. */
export const CUP_EMBLEM = "https://crests.football-data.org/CL.png";

/** Giải đi qua mô hình: lên thanh điều hướng chính và mục giải nổi bật. */
export const isFeatured = (key: LeagueKey) => (leagueInfo(key) as { model?: boolean }).model !== false;
