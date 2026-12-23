import type { Tiebreaker } from "../packages/engine/rules/league.ts";
import type { Position } from "./football";
import type { Result } from "./football-view";
import type { Locale } from "./i18n";

type FootballText = {
  /** Tên gọi chung khi không nói về một giải cụ thể. */
  football: string;
  allLeagues: string;
  tiebreakers: Record<Tiebreaker, string>;
  leagueIntro: (season: string) => string;
  empty: string;
  table: string;
  tableNote: (order: string) => string;
  columns: { rank: string; team: string; played: string; won: string; drawn: string; lost: string; goals: string; diff: string; points: string; form: string };
  upcoming: string;
  results: string;
  none: string;
  round: (n: string) => string;
  delayed: string;
  live: string;
  awaiting: string;
  versus: string;
  matchLink: (home: string, away: string) => string;
  result: Record<Result, { short: string; long: string }>;
  teamIntro: (name: string, season: string) => string;
  position: (rank: number, points: number, played: number) => string;
  /** `capacity` đã định dạng theo ngôn ngữ, hoặc null khi nguồn không rõ. */
  venue: (name: string, capacity: string | null) => string;
  homeGround: (team: string, name: string) => string;
  venueCredit: string;
  founded: (year: number) => string;
  squad: string;
  age: (n: number) => string;
  scorers: { title: string; teamTitle: string; player: string; team: string; goals: string; played: string; perMatch: string; share: string; shareHelp: string;
    bar: (goals: number, penalties: number | null) => string; penaltyKey: string; note: (date: string) => string; more: (n: number) => string };
  ages: (mean: string, count: number, youngest: string, youngestAge: number, oldest: string, oldestAge: number) => string;
  positions: Record<Position | "unknown", string>;
  position_one: Record<Position, string>;
  team: string;
  role: string;
  season: {
    title: string;
    intro: (iterations: string) => string;
    columns: { expected: string; title: string; top4: string; relegation: string };
    note: string;
    updated: string;
    races: { title: string; relegation: string };
    chartHelp: string;
    table: string;
    date: string;
    backfilled: (date: string) => string;
  };
};

const TEXT: Record<Locale, FootballText> = {
  vi: {
    football: "Bóng đá",
    allLeagues: "Các giải",
    tiebreakers: { goal_diff: "hiệu số", goals_for: "bàn thắng", wins: "số trận thắng", head_to_head_points: "điểm đối đầu", head_to_head_goal_diff: "hiệu số đối đầu", head_to_head_goals_for: "bàn thắng đối đầu" },
    leagueIntro: (s) => `Mùa ${s}: bảng xếp hạng, trận sắp tới và kết quả mới nhất.`,
    empty: "Chưa có dữ liệu giải đấu.",
    table: "Bảng xếp hạng",
    tableNote: (order) => `Lucas Sport tính từ kết quả các trận đã xong: điểm, rồi ${order}. Chưa gồm điểm trừ do kỷ luật, nếu có.`,
    columns: { rank: "Hạng", team: "Đội", played: "Trận", won: "Thắng", drawn: "Hoà", lost: "Thua", goals: "Bàn", diff: "Hiệu số", points: "Điểm", form: "5 trận gần nhất" },
    upcoming: "Sắp tới",
    results: "Kết quả",
    none: "Chưa có trận nào.",
    round: (n) => `Vòng ${n}`,
    delayed: "Tỉ số có thể đến trễ vài giờ.",
    live: "Đang đá",
    awaiting: "Chờ kết quả",
    versus: "gặp",
    matchLink: (h, a) => `Trang trận ${h} gặp ${a}`,
    result: { win: { short: "T", long: "Thắng" }, draw: { short: "H", long: "Hoà" }, loss: { short: "B", long: "Thua" } },
    teamIntro: (name, s) => `${name} mùa ${s}: thứ hạng, lịch đấu, kết quả và đội hình.`,
    position: (r, p, n) => `Hạng ${r}, ${p} điểm sau ${n} trận`,
    venue: (name, capacity) => `Sân nhà: ${name}${capacity ? `, sức chứa ${capacity} chỗ` : ""}`,
    homeGround: (team, name) => `Sân nhà của ${team}: ${name}`,
    venueCredit: "Tên sân, sức chứa và năm thành lập: Wikidata (CC0).",
    founded: (year) => `Thành lập năm ${year}`,
    squad: "Đội hình",
    age: (n) => `${n} tuổi`,
    scorers: { title: "Ghi bàn", teamTitle: "Ai ghi bàn cho đội", player: "Cầu thủ", team: "Đội", goals: "Bàn", played: "Trận", perMatch: "Bàn mỗi trận", share: "Phần bàn của đội",
      shareHelp: "trong các bàn đội đã ghi mùa này, bao nhiêu phần là của cầu thủ này. Số càng cao, đội càng dựa vào một người.",
      bar: (g, p) => (p ? `${g} bàn, trong đó ${p} từ phạt đền` : `${g} bàn`), penaltyKey: "Phần nhạt là bàn từ chấm phạt đền.",
      note: (d) => `Số bàn và số trận theo football-data.org, cập nhật ${d}. Bàn mỗi trận và phần bàn của đội do Lucas Sport tính; số trận tính cả lần vào sân từ ghế dự bị nên bàn mỗi trận thiệt cho người hay đá dự bị.`,
      more: (n) => `Xem thêm ${n} cầu thủ` },
    ages: (mean, count, y, ya, o, oa) => `Tuổi trung bình ${mean}, tính trên ${count} cầu thủ có ngày sinh. Trẻ nhất: ${y}, ${ya} tuổi. Lớn tuổi nhất: ${o}, ${oa} tuổi.`,
    positions: { goalkeeper: "Thủ môn", defender: "Hậu vệ", midfielder: "Tiền vệ", forward: "Tiền đạo", unknown: "Chưa rõ vị trí" },
    position_one: { goalkeeper: "Thủ môn", defender: "Hậu vệ", midfielder: "Tiền vệ", forward: "Tiền đạo" },
    team: "Đội",
    role: "Vị trí",
    season: {
      title: "Dự báo cả mùa",
      intro: (n) => `Mô hình đá thử phần còn lại của mùa ${n} lần, mỗi lần rút tỉ số từng trận theo sức mạnh hai đội, rồi đếm xem mỗi đội về đích ở đâu.`,
      columns: { expected: "Điểm dự kiến", title: "Vô địch", top4: "Top 4", relegation: "Xuống hạng" },
      note: "Xác suất, không phải lời hứa: 20% nghĩa là cứ năm mùa như thế này thì xảy ra một lần. Cách mô phỏng mới được kiểm lại trên tám mùa giải nên còn phải theo dõi thêm. Không phải lời khuyên đặt cược.",
      updated: "Cập nhật",
      races: { title: "Cuộc đua vô địch", relegation: "Cuộc chiến trụ hạng: khả năng xuống hạng" },
      chartHelp: "Dùng phím mũi tên trái, phải để xem từng mốc.",
      table: "Xem bảng số liệu",
      date: "Ngày",
      backfilled: (d) => `Các điểm tới ${d} được tính lại sau, mỗi điểm chỉ dùng kết quả đã có tới ngày đó. Chúng cho thấy mô hình hôm nay sẽ nói gì lúc ấy, không phải dự báo đã công bố lúc ấy.`,
    },
  },
  en: {
    football: "Football",
    allLeagues: "Leagues",
    tiebreakers: { goal_diff: "goal difference", goals_for: "goals scored", wins: "wins", head_to_head_points: "head-to-head points", head_to_head_goal_diff: "head-to-head goal difference", head_to_head_goals_for: "head-to-head goals" },
    leagueIntro: (s) => `The ${s} season: table, upcoming matches and latest results.`,
    empty: "No competition data yet.",
    table: "Table",
    tableNote: (order) => `Calculated by Lucas Sport from finished matches: points, then ${order}. Any disciplinary points deductions are not included.`,
    columns: { rank: "Rank", team: "Team", played: "Played", won: "Won", drawn: "Drawn", lost: "Lost", goals: "Goals", diff: "GD", points: "Points", form: "Last 5" },
    upcoming: "Upcoming",
    results: "Results",
    none: "No matches yet.",
    round: (n) => `Matchday ${n}`,
    delayed: "Scores can arrive a few hours late.",
    live: "In play",
    awaiting: "Awaiting result",
    versus: "v",
    matchLink: (h, a) => `Match page: ${h} v ${a}`,
    result: { win: { short: "W", long: "Win" }, draw: { short: "D", long: "Draw" }, loss: { short: "L", long: "Loss" } },
    teamIntro: (name, s) => `${name} in ${s}: league position, fixtures, results and squad.`,
    position: (r, p, n) => `Ranked ${r} with ${p} points from ${n} matches`,
    venue: (name, capacity) => `Home ground: ${name}${capacity ? `, capacity ${capacity}` : ""}`,
    homeGround: (team, name) => `${team}'s home ground: ${name}`,
    venueCredit: "Stadium names, capacities and founding years: Wikidata (CC0).",
    founded: (year) => `Founded in ${year}`,
    squad: "Squad",
    age: (n) => `age ${n}`,
    scorers: { title: "Top scorers", teamTitle: "Who scores for the team", player: "Player", team: "Team", goals: "Goals", played: "Played", perMatch: "Goals per match", share: "Share of team goals",
      shareHelp: "of all the goals the team has scored this season, the part scored by this player. The higher it is, the more the team leans on one person.",
      bar: (g, p) => (p ? `${g} goals, ${p} of them penalties` : `${g} goals`), penaltyKey: "The lighter part is goals from the penalty spot.",
      note: (d) => `Goals and appearances from football-data.org, updated ${d}. Goals per match and share of team goals are calculated by Lucas Sport; appearances include substitute appearances, so goals per match undersells players who often come off the bench.`,
      more: (n) => `Show ${n} more players` },
    ages: (mean, count, y, ya, o, oa) => `Average age ${mean}, across ${count} players with a known birth date. Youngest: ${y}, ${ya}. Oldest: ${o}, ${oa}.`,
    positions: { goalkeeper: "Goalkeepers", defender: "Defenders", midfielder: "Midfielders", forward: "Forwards", unknown: "Position unknown" },
    position_one: { goalkeeper: "Goalkeeper", defender: "Defender", midfielder: "Midfielder", forward: "Forward" },
    team: "Team",
    role: "Position",
    season: {
      title: "Season forecast",
      intro: (n) => `The model plays out the rest of the season ${n} times, drawing each score from the two teams' strength, then counts where every team finishes.`,
      columns: { expected: "Expected points", title: "Champions", top4: "Top 4", relegation: "Relegated" },
      note: "These are probabilities, not promises: 20% means it happens in about one season out of five like this one. The simulation has only been checked against eight past seasons, so treat it with care. Not betting advice.",
      updated: "Updated",
      races: { title: "Title race", relegation: "Relegation battle: chance of going down" },
      chartHelp: "Use the left and right arrow keys to step through dates.",
      table: "View the data table",
      date: "Date",
      backfilled: (d) => `Points up to ${d} were worked out afterwards, each using only results known by that date. They show what today's model would have said then, not forecasts published at the time.`,
    },
  },
};

export const footballText = (locale: Locale) => TEXT[locale];
