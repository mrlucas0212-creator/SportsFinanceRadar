import { isLeaguePhase } from "./cup-view.ts";
import type { Match } from "./football-view.ts";
import type { Locale } from "./i18n.ts";

export type Outing = { days: number; competition: string };

/**
 * Trận liền trước của một đội tính cả cúp và giải quốc nội, và số ngày trọn tới giờ bóng lăn.
 * Đếm cả trận đã lên lịch mà chưa đá: xem trước trận ba tuần thì ngày nghỉ vẫn đúng. Trận nào chưa chốt giờ thì trả null, không đoán.
 */
export function lastOuting(lists: readonly { competition: string; matches: readonly Match[] }[], teamId: number, match: Pick<Match, "id" | "kickoff_at" | "kickoff_confirmed">): Outing | null {
  const [last] = lists.flatMap(({ competition, matches }) => matches
    .filter((m) => m.id !== match.id && (m.home_team_id === teamId || m.away_team_id === teamId) && m.kickoff_at < match.kickoff_at && m.status !== "postponed" && m.status !== "cancelled")
    .map((m) => ({ m, competition }))).sort((a, b) => b.m.kickoff_at.localeCompare(a.m.kickoff_at));
  if (!last || !last.m.kickoff_confirmed || !match.kickoff_confirmed) return null;
  return { days: Math.floor((Date.parse(match.kickoff_at) - Date.parse(last.m.kickoff_at)) / 86_400_000), competition: last.competition };
}

const PHASE = ["top8", "top24", "title"] as const;
const KNOCKOUT = ["last16", "quarter", "semi", "final", "title"] as const;
export type ChanceKey = (typeof PHASE)[number] | (typeof KNOCKOUT)[number];
type Odds = { team_id: number } & Partial<Record<ChanceKey, number>>;

/** Các mốc còn phải tranh của hai đội theo lần mô phỏng mới nhất. Mốc nào mô phỏng không còn tính (đã chốt) thì bỏ dòng. */
export function chanceRows(match: Pick<Match, "round" | "home_team_id" | "away_team_id">, teams: readonly Odds[]): { key: ChanceKey; home: number; away: number }[] {
  const [home, away] = [match.home_team_id, match.away_team_id].map((id) => teams.find((t) => t.team_id === id));
  if (!home || !away) return [];
  return (isLeaguePhase(match) ? PHASE : KNOCKOUT).flatMap((key) => (home[key] === undefined || away[key] === undefined ? [] : [{ key, home: home[key], away: away[key] }]));
}

type CupBacktest = { matches: number; seasons: string; accuracy: number; baseline_accuracy: number };
type Text = {
  description: (home: string, away: string, date: string, round: string | null) => string;
  phaseNote: string;
  first: string;
  /** `open`: trận chưa đá, thứ hạng là lúc này chứ chưa phải lúc bóng lăn. */
  domestic: (open: boolean) => string;
  standing: (team: string, league: string, rank: number, points: number, played: number) => string;
  rest: string;
  outing: (team: string, o: Outing) => string;
  restNote: string;
  chances: string;
  chanceKeys: Record<ChanceKey, string>;
  chanceNote: (date: string) => string;
  trust: (b: CupBacktest) => string;
  noModel: string;
  others: (round: string) => string;
  all: string;
  milestone: string;
};
const pct = (x: number) => Math.round(x * 100);
const day = { vi: (n: number) => `${n} ngày`, en: (n: number) => `${n} ${n === 1 ? "day" : "days"}` };
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

const TEXT: Record<Locale, Text> = {
  vi: {
    description: (h, a, date, round) => `${h} gặp ${a} ở Champions League${round ? ` (${round})` : ""}, ngày ${date}: thứ hạng, phong độ, ngày nghỉ và xác suất của Radar AI kèm lý do.`,
    phaseNote: "Tính từ các trận Champions League mùa này đã xong trước giờ bóng lăn. Hạng là hạng trong bảng chung của vòng phân hạng.",
    first: "Đây là trận Champions League đầu tiên của cả hai đội mùa này.",
    domestic: (open) => (open ? "Ở giải quốc nội lúc này" : "Ở giải quốc nội trước trận này"),
    standing: (t, l, r, p, n) => `${t} (${l}): hạng ${r}, ${p} điểm sau ${n} trận.`,
    rest: "Ngày nghỉ",
    outing: (t, o) => `${t}: ${day.vi(o.days)} kể từ trận liền trước (${o.competition}).`,
    restNote: "Tính cả Champions League và giải quốc nội, theo lịch đang có. Chưa tính cúp quốc gia và giải mà trang chưa theo dõi.",
    chances: "Hai đội còn gì để tranh",
    chanceKeys: { top8: "Vào thẳng vòng 1/8", top24: "Không bị loại sớm (hạng 1–24)", last16: "Vào vòng 1/8", quarter: "Vào tứ kết", semi: "Vào bán kết", final: "Vào chung kết", title: "Vô địch" },
    chanceNote: (d) => `Khả năng theo lần mô phỏng ngày ${d}, trước khi biết kết quả trận này. Đội ngoài năm giải lớn có ít trận để tính hơn nên con số kém chắc hơn.`,
    trust: (b) => `Kiểm lại trên ${b.matches} trận Champions League các mùa ${b.seasons}, Radar AI chọn đúng kết quả ${pct(b.accuracy)}% số trận, so với ${pct(b.baseline_accuracy)}% nếu lúc nào cũng chọn chủ nhà. Đội ngoài năm giải lớn có ít trận để tính hơn nên con số kém chắc hơn.`,
    noModel: "Radar AI chưa được kiểm trên trận giữa các giải khác nhau, nên trang không khoá dự đoán cho trận này.",
    others: (round) => `Các trận khác: ${round}`,
    all: "Bảng và lịch Champions League",
    milestone: "Mốc",
  },
  en: {
    description: (h, a, date, round) => `${h} v ${a} in the Champions League${round ? ` (${round})` : ""} on ${date}: positions, form, days of rest and Radar AI's probabilities with the reasons behind them.`,
    phaseNote: "From this season's Champions League matches that finished before kick-off. The rank is the place in the single league-phase table.",
    first: "This is the first Champions League match of the season for both teams.",
    domestic: (open) => (open ? "In their domestic leagues right now" : "In their domestic leagues before this match"),
    standing: (t, l, r, p, n) => `${t} (${l}): ${ordinal(r)}, ${p} ${p === 1 ? "point" : "points"} from ${n} ${n === 1 ? "match" : "matches"}.`,
    rest: "Days of rest",
    outing: (t, o) => `${t}: ${day.en(o.days)} since the previous match (${o.competition}).`,
    restNote: "Counts the Champions League and the domestic league, on the current schedule. Domestic cups and leagues we do not follow are not included.",
    chances: "What both teams are still playing for",
    chanceKeys: { top8: "Straight to the round of 16", top24: "Staying in (top 24)", last16: "Round of 16", quarter: "Quarter-finals", semi: "Semi-finals", final: "Final", title: "Winning it" },
    chanceNote: (d) => `From the simulation of ${d}, before this result is known. Clubs outside the five big leagues have fewer matches behind them, so their numbers are less certain.`,
    trust: (b) => `Backtested on ${b.matches} Champions League matches (${b.seasons}), Radar AI picked the right result ${pct(b.accuracy)}% of the time, against ${pct(b.baseline_accuracy)}% for always picking the home side. Clubs outside the five big leagues have fewer matches behind them, so their numbers are less certain.`,
    noModel: "Radar AI has not been tested on matches between leagues, so no prediction is locked for this one.",
    others: (round) => `Other matches: ${round}`,
    all: "Champions League table and fixtures",
    milestone: "Stage",
  },
};
export const cupMatchText = (locale: Locale) => TEXT[locale];
