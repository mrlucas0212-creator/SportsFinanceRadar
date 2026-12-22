import type { Position } from "./football";
import type { Result } from "./football-view";
import type { Locale } from "./i18n";

type FootballText = {
  league: string;
  leagueIntro: (season: string) => string;
  empty: string;
  table: string;
  tableNote: string;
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
  squad: string;
  age: (n: number) => string;
  positions: Record<Position | "unknown", string>;
  position_one: Record<Position, string>;
  team: string;
  role: string;
};

const TEXT: Record<Locale, FootballText> = {
  vi: {
    league: "Ngoại hạng Anh",
    leagueIntro: (s) => `Mùa ${s}: bảng xếp hạng, trận sắp tới và kết quả mới nhất.`,
    empty: "Chưa có dữ liệu giải đấu.",
    table: "Bảng xếp hạng",
    tableNote: "Lucas Sport tính từ kết quả các trận đã xong: điểm, rồi hiệu số, rồi bàn thắng. Chưa gồm điểm trừ do kỷ luật, nếu có.",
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
    squad: "Đội hình",
    age: (n) => `${n} tuổi`,
    positions: { goalkeeper: "Thủ môn", defender: "Hậu vệ", midfielder: "Tiền vệ", forward: "Tiền đạo", unknown: "Chưa rõ vị trí" },
    position_one: { goalkeeper: "Thủ môn", defender: "Hậu vệ", midfielder: "Tiền vệ", forward: "Tiền đạo" },
    team: "Đội",
    role: "Vị trí",
  },
  en: {
    league: "Premier League",
    leagueIntro: (s) => `The ${s} season: table, upcoming matches and latest results.`,
    empty: "No competition data yet.",
    table: "Table",
    tableNote: "Calculated by Lucas Sport from finished matches: points, then goal difference, then goals scored. Any disciplinary points deductions are not included.",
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
    squad: "Squad",
    age: (n) => `age ${n}`,
    positions: { goalkeeper: "Goalkeepers", defender: "Defenders", midfielder: "Midfielders", forward: "Forwards", unknown: "Position unknown" },
    position_one: { goalkeeper: "Goalkeeper", defender: "Defender", midfielder: "Midfielder", forward: "Forward" },
    team: "Team",
    role: "Position",
  },
};

export const footballText = (locale: Locale) => TEXT[locale];
