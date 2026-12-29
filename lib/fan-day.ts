import { branchRelation, birthSign, daySign, type BranchRelation, type DaySign } from "../packages/mystic/fallback/can-chi.ts";
import { personalDay, type SolarDate } from "../packages/mystic/fallback/numerology.ts";
import { localDate } from "../packages/mystic/sports/match-reading.ts";
import { schedule, type Match, type Team } from "./football-view.ts";
import { CUP_NAME } from "./cup-view.ts";
import type { Locale } from "./i18n.ts";
import { leagueInfo, type LeagueKey } from "./leagues.ts";
import { matchPath } from "./match-view.ts";

/** "Hôm nay của bạn và đội bóng" (N24). Máy chủ chỉ đưa xuống lịch đá của các đội; mọi phép tính có ngày sinh chạy trên máy người xem. */
export type FanGame = { /** Tên cúp khi trận không thuộc giải quốc nội. */ cup?: string; opponent: string; home: boolean; kickoff_at: string; confirmed: boolean; href: string; date: SolarDate };
export type FanTeam = { slug: string; name: string; games: FanGame[] };
export type FanLeague = { name: string; teams: FanTeam[] };

/** Nơi đá, để biết trận rơi vào ngày nào. Trùng `zone` của giải ở việc khoá bài đọc ngày. */
const ZONES: Record<LeagueKey, string> = {
  "premier-league": "Europe/London", championship: "Europe/London", "la-liga": "Europe/Madrid", "serie-a": "Europe/Rome", bundesliga: "Europe/Berlin",
  "ligue-1": "Europe/Paris", eredivisie: "Europe/Amsterdam", "primeira-liga": "Europe/Lisbon", brasileirao: "America/Sao_Paulo",
};
/** Trận cúp: ngày theo giờ Trung Âu, lịch chính thức của UEFA dùng giờ này. */
const CUP_ZONE = "Europe/Zurich";
const HOUR = 3_600_000;
/** Trang dựng lại vài giờ một lần: trận đầu đá trong khoảng này thì gửi kèm trận sau, để hết trận là máy người xem tự chuyển. */
const SOON = 48 * HOUR;
/** Sau giờ bóng lăn chừng này thì coi như trận đã xong. */
const OVER = 2.5 * HOUR;

type LeagueLike = { key: LeagueKey; teams: Team[]; matches: Match[] };

/** Đội còn trận sắp đá, xếp theo tên trong từng giải. Giải đã xong mùa thì không có mặt. */
export function fanLeagues(leagues: readonly LeagueLike[], locale: Locale, now: number, cup: { teams: Team[]; matches: Match[] } | null = null): FanLeague[] {
  const inCup = new Set(cup?.matches);
  return leagues.flatMap((league) => {
    const short = new Map([...(cup?.teams ?? []), ...league.teams].map((t) => [t.id, t.short_name]));
    const teams = league.teams.flatMap((team): FanTeam[] => {
      const ahead = schedule([...league.matches, ...inCup], team.id).upcoming.filter((m) => !m.kickoff_confirmed || Date.parse(m.kickoff_at) + OVER > now);
      const [first] = ahead;
      if (!first) return [];
      const games = ahead.slice(0, Date.parse(first.kickoff_at) - now < SOON ? 2 : 1).map((m): FanGame => {
        const home = m.home_team_id === team.id;
        // Giờ chưa chốt thì giờ trong dữ liệu là giờ tạm (00:00 UTC): đọc ngày theo UTC.
        return { ...(inCup.has(m) && { cup: CUP_NAME }), opponent: short.get(home ? m.away_team_id : m.home_team_id) ?? "", home, kickoff_at: m.kickoff_at, confirmed: m.kickoff_confirmed, href: matchPath(locale, m), date: localDate(m.kickoff_at, !m.kickoff_confirmed ? "UTC" : inCup.has(m) ? CUP_ZONE : ZONES[league.key]) };
      });
      return [{ slug: team.slug, name: team.short_name, games }];
    });
    return teams.length ? [{ name: leagueInfo(league.key).name[locale], teams: teams.sort((a, b) => a.name.localeCompare(b.name, "vi")) }] : [];
  });
}

export type FanDay = { game: FanGame; today: boolean; day: DaySign; relation: BranchRelation; mine: number; personal_day: number };

/** Bài đọc cho trận sắp tới của đội. `zone`: múi giờ của người xem, chỉ để biết trận có đá hôm nay theo lịch của họ không. */
export function fanDay(birth: SolarDate, games: readonly FanGame[], now: number, zone: string): FanDay | null {
  const game = games.find((g) => !g.confirmed || Date.parse(g.kickoff_at) + OVER > now);
  if (!game) return null;
  const day = daySign(game.date);
  const mine = birthSign(birth).branch_index;
  const on = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(ms);
  return { game, today: game.confirmed && on(Date.parse(game.kickoff_at)) === on(now), day, relation: branchRelation(mine, day.branch_index), mine, personal_day: personalDay(birth, game.date) };
}

type Reading = { fit: string; trip: string };
type Text = {
  pick: string; choose: string; stored: string; none: string;
  title: (team: string, today: boolean) => string;
  versus: (opponent: string, home: boolean) => string;
  dayNote: (day: string, date: string) => string;
  noLink: string; fit: string; trip: string;
  readings: Record<BranchRelation, Reading>;
  task: (n: number) => string; tasks: Record<number, string>;
  facts: string; note: string;
};

// Chỉ nói về cách xem trận, có đủ hai vế, không nói gì về kết quả của đội.
const TEXT: Record<Locale, Text> = {
  vi: {
    pick: "Đội của bạn", choose: "Chọn đội", stored: "Đội bạn chọn chỉ lưu trên máy này.",
    none: "Đội này chưa có trận kế tiếp trong lịch.",
    title: (team, today) => (today ? `Hôm nay của bạn và ${team}` : `Ngày đấu tới của bạn và ${team}`),
    versus: (o, home) => (home ? `Gặp ${o} trên sân nhà` : `Làm khách của ${o}`),
    dayNote: (day, date) => `${day} (${date}, theo ngày tại nơi đá)`,
    noLink: "không có quan hệ đặc biệt với tuổi của bạn",
    fit: "Hợp ở đâu", trip: "Vấp ở đâu",
    readings: {
      same: { fit: "Ngày mang đúng con giáp của bạn. Hợp mặc lại chiếc áo cũ và ngồi đúng chỗ quen.", trip: "Bạn dễ coi trận này là chuyện riêng, pha hỏng nào cũng thấy như lỗi của mình." },
      tam_hop: { fit: "Tam hợp gợi sự đông vui. Hợp xem cùng cả nhóm, càng nhiều người càng rộn.", trip: "Mải chuyện với bạn bè, bạn dễ lỡ đúng pha bóng đáng xem." },
      luc_hop: { fit: "Lục hợp gợi một cặp ăn ý. Hợp xem cùng một người hiểu đội như bạn.", trip: "Chỉ nghe người cùng ý, bạn dễ bỏ qua điều đối thủ làm tốt." },
      xung: { fit: "Lục xung gợi hai phía ngược nhau. Hợp ngồi cạnh một cổ động viên đội bạn và nghe họ kể trận đấu.", trip: "Bạn dễ nóng vì một quyết định của trọng tài. Chậm một nhịp rồi hãy nhắn vào nhóm." },
      hai: { fit: "Lục hại gợi những vướng víu nhỏ. Hợp chuẩn bị sớm: xem lại giờ đá, chỗ ngồi, đồ uống.", trip: "Chuyện lặt vặt dễ làm hỏng buổi xem hơn là tỉ số." },
      none: { fit: "Ngày này nhẹ nhàng. Hợp xem thong thả, không cần nghi thức gì.", trip: "Không có lý do để đổ cho ngày: đội đá hay hay dở là chuyện trên sân." },
    },
    task: (n) => `Việc nhỏ cho ngày đấu (ngày cá nhân số ${n})`,
    tasks: {
      1: "Nói ra suy nghĩ về trận trước giờ bóng lăn, đừng đợi hết trận mới bảo mình biết rồi.", 2: "Rủ một người chưa từng xem đội này.", 3: "Chọn một bài hát cho buổi xem trận.",
      4: "Xem trọn từ lúc hai đội ra sân tới tiếng còi cuối.", 5: "Theo dõi một cầu thủ mà bình thường bạn ít để ý.", 6: "Nhắn hỏi thăm một người bạn mê bóng lâu rồi chưa gặp.",
      7: "Ghi lại một thay đổi chiến thuật bạn tự nhận ra.", 8: "Chọn một điều bạn muốn thấy đội làm tốt hơn trận trước.", 9: "Khen một cầu thủ của đối thủ.",
    },
    facts: "Số liệu và Radar AI của trận này",
    note: "Cho vui, theo tập quán ngày và tuổi. Phần này nói về cách bạn xem trận, không nói gì về kết quả.",
  },
  en: {
    pick: "Your team", choose: "Pick a team", stored: "Your pick is kept on this device only.",
    none: "This team has no next match on the calendar yet.",
    title: (team, today) => (today ? `Today for you and ${team}` : `Next match day for you and ${team}`),
    versus: (o, home) => (home ? `At home to ${o}` : `Away at ${o}`),
    dayNote: (day, date) => `${day} (${date}, by the date at the venue)`,
    noLink: "no special link with your sign",
    fit: "Where it clicks", trip: "Where it trips",
    readings: {
      same: { fit: "The day carries your own animal. Dig out the old shirt and take your usual seat.", trip: "You may take this one personally, as if every misplaced pass were yours." },
      tam_hop: { fit: "A harmony-trio day suits a crowd. Watch it with the whole group.", trip: "Good company is distracting. Don't be mid-story when the goal goes in." },
      luc_hop: { fit: "A pair day is best shared with the one friend who knows the team as well as you do.", trip: "Two people who always agree can miss what the other side is doing well." },
      xung: { fit: "Opposite signs, so try the opposite view: sit with a rival fan and hear their version of the game.", trip: "One refereeing call could set you off. Count to ten before you text the group." },
      hai: { fit: "A day for small snags. Sort out the kick-off time, the seat and the snacks early.", trip: "It's the little annoyances, not the score, that could spoil your evening." },
      none: { fit: "An easy-going day. No rituals needed, just watch.", trip: "You can't blame the calendar for this one. It's all down to the pitch." },
    },
    task: (n) => `One small thing for match day (personal day ${n})`,
    tasks: {
      1: "Say what you think before kick-off, not after the final whistle.", 2: "Bring along someone who has never watched this team.", 3: "Pick a song for the match.",
      4: "Watch it all, from the walk-out to the last whistle.", 5: "Follow one player you normally overlook.", 6: "Message a football friend you haven't seen in a while.",
      7: "Write down one tactical change you spotted yourself.", 8: "Choose one thing you want the team to do better than last time.", 9: "Give an opposing player some credit.",
    },
    facts: "Data and Radar AI for this match",
    note: "Just for fun, based on traditional day and birth-year signs. It is about how you watch, and says nothing about the result.",
  },
};
export const fanDayText = (locale: Locale) => TEXT[locale];
