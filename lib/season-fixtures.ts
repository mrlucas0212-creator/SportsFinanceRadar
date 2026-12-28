import type { Locale } from "./i18n.ts";
import { leaguePath, type LeagueKey } from "./leagues.ts";
import type { Match } from "./football-view.ts";

/** Trang "lịch cả mùa theo vòng" của một giải: đường dẫn, chữ, và phép xếp trận vào vòng. Hàm thuần. */
export const FIXTURES_TEXT = {
  vi: {
    file: "lich-thi-dau", anchor: "vong", param: "doi",
    title: (league: string, season: string) => `Lịch thi đấu ${league} ${season} theo vòng`,
    description: (league: string, season: string, total: number, done: number) => `Đủ ${total} trận ${league} ${season}, xếp theo vòng: ngày giờ, tỉ số ${done} trận đã xong và trang riêng của từng trận.`,
    intro: (total: number, done: number) => done === total ? `Cả ${total} trận của mùa đã có kết quả.` : `${total} trận của cả mùa, ${done} trận đã có kết quả. Bấm vào một trận để xem số liệu và nhận định.`,
    crumb: "Lịch thi đấu", round: (r: string) => `Vòng ${r}`, other: "Trận khác", next: (r: string) => `Tới vòng ${r}, vòng sắp đá`, rounds: "Các vòng",
    team: "Chỉ xem một đội", all: "Tất cả các đội", done: (n: number, of: number) => (n === of ? "đã xong" : n === 0 ? "chưa đá" : `xong ${n}/${of} trận`),
    tbc: "chưa chốt giờ", postponed: "Hoãn", cancelled: "Huỷ", waiting: "Chờ kết quả", live: "Đang đá",
    more: (total: number) => `Xem lịch cả mùa theo vòng (${total} trận)`, moreTeam: "Xem lịch và kết quả cả mùa của đội", moreRound: (r: string) => `Xem cả vòng ${r} trong lịch mùa`,
  },
  en: {
    file: "fixtures", anchor: "matchday", param: "team",
    title: (league: string, season: string) => `${league} ${season} fixtures by matchday`,
    description: (league: string, season: string, total: number, done: number) => `All ${total} ${league} matches of ${season}, grouped by matchday: dates, kick-off times, ${done} final scores and a page for every match.`,
    intro: (total: number, done: number) => done === total ? `All ${total} matches of the season have been played.` : `${total} matches this season, ${done} already played. Open any match for its numbers and preview.`,
    crumb: "Fixtures", round: (r: string) => `Matchday ${r}`, other: "Other matches", next: (r: string) => `Go to matchday ${r}, up next`, rounds: "Matchdays",
    team: "Show one team", all: "All teams", done: (n: number, of: number) => (n === of ? "completed" : n === 0 ? "not started" : `${n} of ${of} played`),
    tbc: "time TBC", postponed: "Postponed", cancelled: "Cancelled", waiting: "Awaiting result", live: "In play",
    more: (total: number) => `See the full season by matchday (${total} matches)`, moreTeam: "See the team's full season", moreRound: (r: string) => `See all of matchday ${r} in the season schedule`,
  },
} as const;

export const fixturesPath = (locale: Locale, key: LeagueKey) => `${leaguePath(locale, key)}/${FIXTURES_TEXT[locale].file}`;
/** Chỗ của một vòng trên trang. Vòng mang tên (play-off) thì đổi tên thành chữ thường nối gạch. */
export const roundId = (locale: Locale, round: string | null) =>
  `${FIXTURES_TEXT[locale].anchor}-${round === null ? "0" : round.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
/** Lịch cả mùa của một đội. Tham số chỉ trình duyệt đọc, nên mọi đội dùng chung một trang đã dựng. */
export const teamFixturesPath = (locale: Locale, key: LeagueKey, slug: string) => `${fixturesPath(locale, key)}?${FIXTURES_TEXT[locale].param}=${slug}`;

export type Round = { round: string | null; matches: Match[]; done: number };
const byTime = (a: Match, b: Match) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id;
/** Ngày giữa của vòng: một trận đá bù không kéo cả vòng đi theo. */
const middle = (r: Round) => Date.parse(r.matches[r.matches.length >> 1]!.kickoff_at);

/** Vòng đánh số theo thứ tự số, rồi tới vòng mang tên theo ngày đá, cuối cùng là trận không ghi vòng. */
export function roundsOf(matches: readonly Match[]): Round[] {
  const by = new Map<string | null, Match[]>();
  for (const m of matches.toSorted(byTime)) by.set(m.round, [...(by.get(m.round) ?? []), m]);
  const order = (r: Round) => (r.round === null ? 2 : /^\d+$/.test(r.round) ? 0 : 1);
  return [...by].map(([round, list]) => ({ round, matches: list, done: list.filter((m) => m.status === "finished" && m.home_score !== null).length }))
    .sort((a, b) => order(a) - order(b) || (order(a) === 0 ? Number(a.round) - Number(b.round) : middle(a) - middle(b)));
}

/** Vòng để đưa người đọc tới: vòng sớm nhất còn trận chưa đá mà ngày chính chưa qua; hết rồi thì vòng còn trận đá bù. */
export function currentRound(rounds: readonly Round[], now: number): string | null {
  const open = rounds.filter((r) => r.round !== null && r.matches.some((m) => m.status === "scheduled" || m.status === "live" || m.status === "halftime"));
  const ahead = open.filter((r) => middle(r) >= now - 86_400_000).sort((a, b) => middle(a) - middle(b));
  return (ahead[0] ?? open[0])?.round ?? null;
}

/** 0 chưa đá, 1 đang đá, 2 xong, 3 hoãn, 4 huỷ. */
export type State = 0 | 1 | 2 | 3 | 4;
/** Một dòng gửi xuống máy người đọc: mã, đội nhà, đội khách, giờ (giây), đã chốt giờ, trạng thái, tỉ số, đường dẫn. */
export type FixtureRow = readonly [id: number, home: number, away: number, at: number, confirmed: 0 | 1, state: State, score: string, slug: string];
export const packFixture = (locale: Locale, m: Match): FixtureRow => [
  m.id, m.home_team_id, m.away_team_id, Date.parse(m.kickoff_at) / 1000, m.kickoff_confirmed ? 1 : 0,
  m.status === "finished" && m.home_score !== null ? 2 : m.status === "live" || m.status === "halftime" ? 1 : m.status === "postponed" ? 3 : m.status === "cancelled" ? 4 : 0,
  m.home_score !== null && m.away_score !== null ? `${m.home_score}–${m.away_score}` : "", locale === "vi" ? m.slug_vi : m.slug_en,
];
