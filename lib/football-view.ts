import { rankTeams, type LeagueRules, type TableRow, type Tiebreaker } from "../packages/engine/rules/league.ts";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";

export type Venue = { name: string; capacity: number | null };
/** `founded`: năm thành lập, khi đã nạp. */
export type Team = { id: number; slug: string; name: string; short_name: string; /** Mã ba chữ (ARS); chưa có thì dùng tên ngắn. */ code?: string | null; /** Đường dẫn huy hiệu chính thức; chưa có thì vẽ huy hiệu bằng mã ba chữ. */ crest?: string | null; venue?: Venue | null; founded?: number | null; /** Số điểm bị trừ theo `seasons.rules.deductions` của mùa. */ deducted?: number };
export type Match = {
  id: number;
  round: string | null;
  kickoff_at: string;
  /** false: mới có ngày dự kiến, giờ trong `kickoff_at` là giờ tạm của nguồn. */
  kickoff_confirmed: boolean;
  status: "scheduled" | "live" | "halftime" | "finished" | "postponed" | "cancelled";
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
  slug_vi: string;
  slug_en: string;
};
export type Result = "win" | "draw" | "loss";
export type Standing = TableRow & { rank: number; form: Result[] };

export const TEAMS: Record<Locale, string> = { vi: "/vi/doi-bong", en: "/en/teams" };
export { leaguePath } from "./leagues.ts";
export const teamPath = (locale: Locale, slug: string) => `${TEAMS[locale]}/${slug}`;
export const alternatesOf = (locale: Locale, path: (l: Locale) => string) => ({
  canonical: path(locale),
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, path(l)])), "x-default": path(DEFAULT_LOCALE) },
});

/**
 * Thứ tự khi bằng điểm lấy từ điều lệ đã khai báo của mùa (`seasons.rules`). Giải chưa khai báo điều lệ thì dùng hiệu số rồi bàn thắng.
 * Điểm trừ đi theo từng đội (`Team.deducted`), nên mọi bảng trên trang tính giống nhau. Chưa có nguồn nạp tự động: khai báo tay trong điều lệ của mùa.
 */
export const DEFAULT_ORDER: Tiebreaker[] = ["goal_diff", "goals_for"];
export const tableRules = (teams: Team[], tiebreakers: Tiebreaker[] | null): LeagueRules =>
  ({ points: { win: 3, draw: 1, loss: 0 }, tiebreakers: tiebreakers ?? DEFAULT_ORDER, deductions: teams.flatMap((t) => (t.deducted ? [{ team_id: t.id, points: t.deducted }] : [])), slots: [] });

/** Trận play-off lên hạng, trụ hạng hay trận quyết định mang tên vòng thay vì số vòng: không tính vào bảng xếp hạng. */
export const inTable = (m: Pick<Match, "round">) => m.round === null || /^\d+$/.test(m.round);

type Played = Match & { home_score: number; away_score: number };
const isPlayed = (m: Match): m is Played => m.status === "finished" && m.home_score !== null && m.away_score !== null;
const byTime = (a: Match, b: Match) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id;

export function resultFor(teamId: number, m: Match): Result | null {
  if (!isPlayed(m)) return null;
  const gap = (m.home_score - m.away_score) * (m.home_team_id === teamId ? 1 : -1);
  return gap > 0 ? "win" : gap < 0 ? "loss" : "draw";
}

/** Kết quả năm trận gần nhất, cũ trước mới sau. */
export const formOf = (teamId: number, matches: Match[]): Result[] =>
  matches
    .filter((m) => m.home_team_id === teamId || m.away_team_id === teamId)
    .sort(byTime)
    .flatMap((m) => resultFor(teamId, m) ?? [])
    .slice(-5);

/** Đội bằng nhau ở mọi tiêu chí thì cùng hạng. */
export function standings(teams: Team[], matches: Match[], tiebreakers: Tiebreaker[] | null = null): Standing[] {
  let rank = 1;
  return rankTeams(teams.map((t) => t.id), matches.filter(isPlayed).filter(inTable), tableRules(teams, tiebreakers)).flatMap((group) => {
    const at = rank;
    rank += group.length;
    return group.map((row) => ({ ...row, rank: at, form: formOf(row.team_id, matches) }));
  });
}

/** Đã tới giờ bóng lăn mà nguồn chưa báo gì thêm: không được hiện như trận chưa đá. */
export const isAwaiting = (m: Match, now: number) => m.status === "scheduled" && m.kickoff_confirmed && Date.parse(m.kickoff_at) <= now;

/** Trận chưa xong từ sớm tới muộn, và trận đã xong từ mới tới cũ. Trận hoãn hay huỷ không có giờ chắc chắn nên không nằm ở "sắp tới". */
export function schedule(matches: Match[], teamId?: number) {
  const mine = matches.filter((m) => teamId === undefined || m.home_team_id === teamId || m.away_team_id === teamId).sort(byTime);
  return {
    upcoming: mine.filter((m) => m.status === "scheduled" || m.status === "live" || m.status === "halftime"),
    results: mine.filter(isPlayed).reverse(),
  };
}

/** Năm màu phân loại đầu của bảng màu biểu đồ, đã kiểm cho người mù màu trên nền trắng; không dùng màu áo câu lạc bộ. */
export type SquadAges = { count: number; mean: number; youngest: { name: string; age: number }; oldest: { name: string; age: number } };

/** Tuổi của đội hình từ những cầu thủ có ngày sinh. Dưới ba người thì không tóm tắt. Bằng tuổi thì lấy người đứng trước trong danh sách. */
export function squadAges(players: { name: string; age: number }[]): SquadAges | null {
  if (players.length < 3) return null;
  const youngest = players.reduce((a, b) => (b.age < a.age ? b : a));
  const oldest = players.reduce((a, b) => (b.age > a.age ? b : a));
  return { count: players.length, mean: players.reduce((a, p) => a + p.age, 0) / players.length, youngest, oldest };
}

export const SERIES_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"] as const;

export type RaceSeries = { team_id: number; name: string; color: string; values: (number | null)[] };
export type Race = { times: string[]; series: RaceSeries[]; backfilled_until: string | null };

/**
 * Gom các điểm thành chuỗi theo đội trên cùng một trục thời gian. Hai lần mô phỏng trong cùng một ngày (UTC) chỉ giữ lần sau.
 * Màu gán theo tên đội xếp abc, không theo thứ hạng, để đội không đổi màu khi thứ tự đổi.
 */
export function buildRace(points: { team_id: number; as_of: string; probability: number; backfilled: boolean }[], names: Map<number, string>): Race | null {
  const byDay = new Map<string, string>();
  for (const t of [...new Set(points.map((p) => p.as_of))].sort((a, b) => Date.parse(a) - Date.parse(b))) byDay.set(new Date(t).toISOString().slice(0, 10), t);
  const times = [...byDay.values()];
  if (times.length < 2) return null;
  const teams = [...new Set(points.map((p) => p.team_id))].filter((id) => names.has(id)).sort((a, b) => names.get(a)!.localeCompare(names.get(b)!));
  const at = new Map(points.map((p) => [`${p.team_id}|${p.as_of}`, p.probability]));
  const backfilled = points.filter((p) => p.backfilled && times.includes(p.as_of)).map((p) => p.as_of).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
  return {
    times,
    backfilled_until: backfilled,
    series: teams.slice(0, SERIES_COLORS.length).map((id, i) => ({ team_id: id, name: names.get(id)!, color: SERIES_COLORS[i]!, values: times.map((t) => at.get(`${id}|${t}`) ?? null) })),
  };
}

/** Sau một lần đổi bản chính, một trận có dòng của cả bản cũ lẫn bản mới: chỉ giữ dòng của bản mới nhất. Hàng vào phải xếp bản mới trước. */
export function newestVersionOnly<T extends { match_id: number | string }>(rows: readonly T[]): T[] {
  const seen = new Set<number>();
  return rows.filter((r) => !seen.has(Number(r.match_id)) && Boolean(seen.add(Number(r.match_id))));
}
