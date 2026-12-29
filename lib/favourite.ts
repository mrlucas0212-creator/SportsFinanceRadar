import type { Locale } from "./i18n.ts";
import { CUP_NAME } from "./cup-view.ts";
import { leagueInfo, type LeagueKey } from "./leagues.ts";
import { resultFor, schedule, standings, teamPath, type Match, type Result, type Team } from "./football-view.ts";
import { matchPath, percents } from "./match-view.ts";
import type { Tiebreaker } from "../packages/engine/rules/league.ts";

/** Chỗ duy nhất trang ghi vào bộ nhớ trình duyệt: slug của đội người xem chọn. Không rời máy. */
export const FAVOURITE_KEY = "lucas-sport:doi-cua-toi";
export const FAVOURITE_EVENT = "lucas-sport:doi-cua-toi";

/** Chỉ nhận đúng dạng slug: giá trị lạ trong bộ nhớ (do tiện ích hay người khác ghi) coi như chưa chọn. */
export const parseFavourite = (raw: string | null | undefined): string | null => (raw && raw.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw) ? raw : null);

export type TeamCard = {
  slug: string;
  name: string;
  league: string;
  href: string;
  rank: number;
  points: number;
  played: number;
  form: Result[];
  next: { /** Tên cúp khi trận kế tiếp không thuộc giải quốc nội. */ cup: string | null; opponent: string; home: boolean; kickoff_at: string; confirmed: boolean; href: string; chance: { win: number; draw: number; loss: number } | null } | null;
  last: { cup: string | null; home: string; away: string; score: string; result: Result; href: string } | null;
};

type LeagueLike = { key: LeagueKey; tiebreakers: Tiebreaker[] | null; teams: Team[]; matches: Match[] };
type Shares = { p_home: number; p_draw: number; p_away: number };

type CupLike = { teams: Team[]; matches: Match[] };

/** Một thẻ gọn cho mỗi đội của mọi giải: thứ hạng, trận kế tiếp (kèm khả năng theo mô hình nếu đã khoá), trận gần nhất. Hai trận này tính cả cúp châu Âu; thứ hạng và phong độ chỉ theo giải. */
export function teamCards(leagues: LeagueLike[], model: (matchId: number) => Shares | null, locale: Locale, cup: CupLike | null = null): TeamCard[] {
  return leagues.flatMap((league) => {
    const table = standings(league.teams, league.matches, league.tiebreakers);
    const short = (id: number) => (league.teams.find((t) => t.id === id) ?? cup?.teams.find((t) => t.id === id))?.short_name ?? "";
    const inCup = new Set(cup?.matches);
    const all = [...league.matches, ...inCup];
    const cupName = (m: Match) => (inCup.has(m) ? CUP_NAME : null);
    return league.teams.flatMap((team) => {
      const row = table.find((r) => r.team_id === team.id);
      if (!row) return [];
      const { upcoming, results } = schedule(all, team.id);
      const next = upcoming.find((m) => m.status === "scheduled");
      const last = results[0];
      const home = next?.home_team_id === team.id;
      const p = next ? model(next.id) : null;
      const shares = p ? percents(home ? [p.p_home, p.p_draw, p.p_away] : [p.p_away, p.p_draw, p.p_home]) : null;
      return [{
        slug: team.slug, name: team.name, league: leagueInfo(league.key).name[locale], href: teamPath(locale, team.slug),
        rank: row.rank, points: row.points, played: row.played, form: row.form,
        next: next ? {
          cup: cupName(next),
          opponent: short(home ? next.away_team_id : next.home_team_id), home, kickoff_at: next.kickoff_at, confirmed: next.kickoff_confirmed, href: matchPath(locale, next),
          chance: shares ? { win: shares[0]!, draw: shares[1]!, loss: shares[2]! } : null,
        } : null,
        last: last ? { cup: cupName(last), home: short(last.home_team_id), away: short(last.away_team_id), score: `${last.home_score}–${last.away_score}`, result: resultFor(team.id, last)!, href: matchPath(locale, last) } : null,
      }];
    });
  });
}

type Text = {
  title: string;
  choose: string;
  chosen: string;
  remove: string;
  hint: string;
  prompt: string;
  promptLink: string;
  position: (rank: number, points: number, played: number) => string;
  next: string;
  last: string;
  versus: (opponent: string, home: boolean) => string;
  chance: (c: { win: number; draw: number; loss: number }) => string;
  pending: string;
  result: Record<Result, string>;
  teamPage: string;
  stored: string;
};

const TEXT: Record<Locale, Text> = {
  vi: {
    title: "Đội của bạn",
    choose: "Chọn làm đội của tôi",
    chosen: "Đây là đội của bạn",
    remove: "Bỏ chọn",
    hint: "Lựa chọn chỉ lưu trên máy này để trang chủ hiện đội của bạn trước tiên.",
    prompt: "Chọn một đội để trang chủ hiện đội đó trước tiên.",
    promptLink: "Xem các giải và chọn đội",
    position: (r, p, n) => `Hạng ${r}, ${p} điểm sau ${n} trận`,
    next: "Trận kế tiếp",
    last: "Trận gần nhất",
    versus: (o, home) => (home ? `gặp ${o} trên sân nhà` : `làm khách của ${o}`),
    chance: (c) => `Radar AI: thắng ${c.win}%, hoà ${c.draw}%, thua ${c.loss}%`,
    pending: "Radar AI khoá dự đoán trong 96 giờ trước giờ bóng lăn.",
    result: { win: "thắng", draw: "hoà", loss: "thua" },
    teamPage: "Trang của đội",
    stored: "Lựa chọn này chỉ nằm trên máy của bạn.",
  },
  en: {
    title: "Your team",
    choose: "Make this my team",
    chosen: "This is your team",
    remove: "Remove",
    hint: "Your choice is kept on this device only, so the home page can show your team first.",
    prompt: "Pick a team and the home page will show it first.",
    promptLink: "Browse the leagues and pick a team",
    position: (r, p, n) => `Ranked ${r} with ${p} points from ${n} matches`,
    next: "Next match",
    last: "Latest match",
    versus: (o, home) => (home ? `at home to ${o}` : `away at ${o}`),
    chance: (c) => `Radar AI: win ${c.win}%, draw ${c.draw}%, loss ${c.loss}%`,
    pending: "Radar AI locks its prediction within 96 hours of kick-off.",
    result: { win: "won", draw: "drew", loss: "lost" },
    teamPage: "Team page",
    stored: "This choice stays on your device.",
  },
};

export const favouriteText = (locale: Locale) => TEXT[locale];
