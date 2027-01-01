import type { Tiebreaker } from "../packages/engine/rules/league.ts";
import type { Position } from "./football";
import type { Result } from "./football-view";
import type { Locale } from "./i18n";

type FootballText = {
  /** Tên gọi chung khi không nói về một giải cụ thể. */
  football: string;
  allLeagues: string;
  tiebreakers: Record<Tiebreaker, string>;
  rulesLink: string;
  /** Khi kho mới có mục thể thức của giải, chưa có mục điều lệ xếp hạng. */
  formatLink: string;
  leagueIntro: (season: string) => string;
  /** Đứng trước tên trận gần nhất đã có trong số liệu. */
  asOf: string;
  /** Tiêu đề thẻ trang: nêu thứ người đọc tìm (bảng xếp hạng, lịch, dự báo). */
  leagueTitle: (name: string, season: string) => string;
  teamTitle: (name: string, season: string) => string;
  empty: string;
  table: string;
  tableNote: (order: string, deducted: { name: string; points: number }[]) => string;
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
  aliases: (names: string[]) => string;
  founded: (year: number) => string;
  squad: string;
  age: (n: number) => string;
  views: { label: string; all: string; home: string; away: string; venueNote: string };
  rank: { title: string; help: string; first: string; last: (n: number) => string; none: string;
    read: (n: number, date: string, result: "win" | "draw" | "loss", score: string, opponent: string, atHome: boolean, rank: number, points: number) => string;
    summary: (best: number, worst: number, now: number) => string };
  strength: { title: string; teamTitle: string; help: string; axisX: [string, string]; axisY: [string, string]; corners: [string, string, string, string];
    read: (name: string, attack: number, concede: number, attackRank: number, defenceRank: number, size: number) => string;
    table: string; team: string; attack: string; defence: string; note: (matches: number, home: string, away: string) => string };
  scorers: { title: string; teamTitle: string; player: string; team: string; goals: string; played: string; perMatch: string; share: string; shareHelp: string; last: (season: string) => string; lastHelp: string; lastCell: (goals: number, played: number) => string;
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
    rulesLink: "Đọc điều lệ xếp hạng đầy đủ.",
    formatLink: "Đọc thêm về thể thức của giải.",
    tiebreakers: { goal_diff: "hiệu số", goals_for: "bàn thắng", wins: "số trận thắng", head_to_head_points: "điểm đối đầu", head_to_head_goal_diff: "hiệu số đối đầu", head_to_head_away_goals: "bàn sân khách khi đối đầu", away_goals: "bàn sân khách", away_wins: "số trận thắng sân khách", opponent_points: "tổng điểm của các đối thủ", opponent_goal_diff: "tổng hiệu số của các đối thủ", opponent_goals_for: "tổng bàn thắng của các đối thủ", head_to_head_goals_for: "bàn thắng đối đầu" },
    asOf: "Số liệu tính tới trận",
    leagueIntro: (s) => `Mùa ${s}: bảng xếp hạng, trận sắp tới và kết quả mới nhất.`,
    leagueTitle: (name, s) => `${name} ${s}: bảng xếp hạng, lịch, dự báo`,
    teamTitle: (name, s) => `${name} ${s}: lịch, kết quả, thứ hạng`,
    empty: "Chưa có dữ liệu giải đấu.",
    table: "Bảng xếp hạng",
    tableNote: (order, deducted) => `Sports Finance Radar tính từ kết quả các trận đã xong: điểm, rồi ${order}. ${deducted.length > 0 ? `Đã trừ điểm kỷ luật: ${deducted.map((d) => `${d.name} ${d.points} điểm`).join(", ")}.` : "Chưa ghi nhận điểm trừ kỷ luật nào ở mùa này."}`,
    columns: { rank: "Hạng", team: "Đội", played: "Trận", won: "Thắng", drawn: "Hoà", lost: "Thua", goals: "Bàn", diff: "Hiệu số", points: "Điểm", form: "5 trận gần nhất" },
    upcoming: "Sắp tới",
    results: "Kết quả",
    none: "Chưa có trận nào.",
    round: (n) => `Vòng ${n}`,
    delayed: "Tỉ số trận đang đá tự cập nhật, thường chậm 2 đến 5 phút. Bảng xếp hạng và dự báo tính lại sau trận, có khi chậm vài giờ.",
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
    aliases: (names) => `Còn gọi là ${names.join(", ")}`,
    founded: (year) => `Thành lập năm ${year}`,
    squad: "Đội hình",
    age: (n) => `${n} tuổi`,
    views: { label: "Cách xem bảng", all: "Tất cả", home: "Sân nhà", away: "Sân khách", venueNote: "Bảng sân nhà và sân khách xếp theo điểm, hiệu số, rồi bàn thắng; không xét đối đầu vì mỗi đội chỉ được tính một nửa số trận." },
    rank: { title: "Vị trí qua từng trận", help: "Trỏ vào đồ thị hoặc dùng phím mũi tên để xem từng trận.", first: "Trận 1", last: (n) => `Trận ${n}`, none: "",
      read: (n, date, r, score, opp, home, rank, pts) => `Sau trận ${n} (${date}, ${r === "win" ? "thắng" : r === "draw" ? "hoà" : "thua"} ${opp} ${score}${home ? " trên sân nhà" : " trên sân khách"}): hạng ${rank}, ${pts} điểm.`,
      summary: (best, worst, now) => `Mùa này đội từng lên cao nhất hạng ${best}, xuống thấp nhất hạng ${worst}, hiện đứng hạng ${now}. Hạng tính trên bảng của đúng ngày hôm đó, nên đội đá bù muộn có thể tạm tụt.` },
    strength: { title: "Bản đồ công–thủ", teamTitle: "Sức công và sức thủ", help: "Mỗi chấm là một đội. Trỏ vào chấm hoặc bấm Tab để đọc đội đó.",
      axisX: ["ghi ít bàn", "ghi nhiều bàn"], axisY: ["thủng ít", "thủng nhiều"],
      corners: ["Thủ chắc, công yếu", "Công mạnh, thủ chắc", "Yếu cả hai mặt", "Công mạnh, thủ hở"],
      read: (name, a, c, ar, dr, n) => `${name}: ${pctWord(a, "ghi nhiều hơn", "ghi ít hơn", "ghi bàn ngang")} đội trung bình${pctTail(a)} (công hạng ${ar}/${n}), ${pctWord(c, "thủng nhiều hơn", "thủng ít hơn", "thủng lưới ngang mức trung bình")}${pctTail(c)} (thủ hạng ${dr}/${n}).`,
      table: "Xem số của mọi đội", team: "Đội", attack: "Sức công", defence: "Thủng lưới",
      note: (m, h, a) => `Sports Finance Radar tính từ tỉ số ${m} trận đã xong: mỗi con số đã chỉnh theo độ mạnh của đối thủ và lợi thế sân nhà (chủ nhà ghi trung bình ${h} bàn, khách ${a}). 100% là đội trung bình của giải. Đầu mùa ít trận nên con số được kéo về mức trung bình; nó tả những gì đã xảy ra, chưa tính may rủi trong dứt điểm.` },
    scorers: { title: "Ghi bàn", teamTitle: "Ai ghi bàn cho đội", player: "Cầu thủ", team: "Đội", goals: "Bàn", played: "Trận", perMatch: "Bàn mỗi trận", share: "Phần bàn của đội", last: (s) => `Mùa ${s}`, lastHelp: "số bàn và số trận ở giải vô địch quốc gia mùa trước, trong các giải Sports Finance Radar có danh sách ghi bàn. Trống: cầu thủ không có tên trong danh sách ghi bàn mùa đó.", lastCell: (g, p) => `${g} bàn, ${p} trận`,
      shareHelp: "trong các bàn đội đã ghi mùa này, bao nhiêu phần là của cầu thủ này. Số càng cao, đội càng dựa vào một người.",
      bar: (g, p) => (p ? `${g} bàn, trong đó ${p} từ phạt đền` : `${g} bàn`), penaltyKey: "Phần nhạt là bàn từ chấm phạt đền.",
      note: (d) => `Số bàn và số trận theo football-data.org, cập nhật ${d}. Bàn mỗi trận và phần bàn của đội do Sports Finance Radar tính; số trận tính cả lần vào sân từ ghế dự bị nên bàn mỗi trận thiệt cho người hay đá dự bị.`,
      more: (n) => `Xem thêm ${n} cầu thủ` },
    ages: (mean, count, y, ya, o, oa) => `Tuổi trung bình ${mean}, tính trên ${count} cầu thủ có ngày sinh. Trẻ nhất: ${y}, ${ya} tuổi. Lớn tuổi nhất: ${o}, ${oa} tuổi.`,
    positions: { goalkeeper: "Thủ môn", defender: "Hậu vệ", midfielder: "Tiền vệ", forward: "Tiền đạo", unknown: "Chưa rõ vị trí" },
    position_one: { goalkeeper: "Thủ môn", defender: "Hậu vệ", midfielder: "Tiền vệ", forward: "Tiền đạo" },
    team: "Đội",
    role: "Vị trí",
    season: {
      title: "Dự báo cả mùa",
      intro: () => `Radar AI mô phỏng phần còn lại của mùa rất nhiều lần rồi đếm xem mỗi đội về đích ở đâu.`,
      columns: { expected: "Điểm dự kiến", title: "Vô địch", top4: "Top 4", relegation: "Xuống hạng" },
      note: "Xác suất, không phải lời hứa: 20% nghĩa là cứ năm mùa như thế này thì xảy ra một lần. Cách mô phỏng mới được kiểm lại trên tám mùa giải nên còn phải theo dõi thêm. Không phải lời khuyên đặt cược.",
      updated: "Cập nhật",
      races: { title: "Cuộc đua vô địch", relegation: "Cuộc chiến trụ hạng: khả năng xuống hạng" },
      chartHelp: "Dùng phím mũi tên trái, phải để xem từng mốc.",
      table: "Xem bảng số liệu",
      date: "Ngày",
      backfilled: (d) => `Các điểm tới ${d} được tính lại sau, mỗi điểm chỉ dùng kết quả đã có tới ngày đó. Chúng cho thấy Radar AI hôm nay sẽ nói gì lúc ấy, không phải dự báo đã công bố lúc ấy.`,
    },
  },
  en: {
    football: "Football",
    allLeagues: "Leagues",
    rulesLink: "Read the full ranking rules.",
    formatLink: "Read more about the format.",
    tiebreakers: { goal_diff: "goal difference", goals_for: "goals scored", wins: "wins", head_to_head_points: "head-to-head points", head_to_head_goal_diff: "head-to-head goal difference", head_to_head_away_goals: "head-to-head away goals", away_goals: "away goals", away_wins: "away wins", opponent_points: "opponents' combined points", opponent_goal_diff: "opponents' combined goal difference", opponent_goals_for: "opponents' combined goals", head_to_head_goals_for: "head-to-head goals" },
    asOf: "Figures include results up to",
    leagueIntro: (s) => `The ${s} season: table, upcoming matches and latest results.`,
    leagueTitle: (name, s) => `${name} ${s}: table, fixtures, forecast`,
    teamTitle: (name, s) => `${name} ${s}: fixtures, results, table`,
    empty: "No competition data yet.",
    table: "Table",
    tableNote: (order, deducted) => `Calculated by Sports Finance Radar from finished matches: points, then ${order}. ${deducted.length > 0 ? `Disciplinary deductions applied: ${deducted.map((d) => `${d.name} ${d.points} pts`).join(", ")}.` : "No disciplinary points deduction is on record here this season."}`,
    columns: { rank: "Rank", team: "Team", played: "Played", won: "Won", drawn: "Drawn", lost: "Lost", goals: "Goals", diff: "GD", points: "Points", form: "Last 5" },
    upcoming: "Upcoming",
    results: "Results",
    none: "No matches yet.",
    round: (n) => `Matchday ${n}`,
    delayed: "Scores of matches in play update on their own, usually 2 to 5 minutes behind. The table and forecasts are recalculated after matches, sometimes a few hours later.",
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
    aliases: (names) => `Also known as ${names.join(", ")}`,
    founded: (year) => `Founded in ${year}`,
    squad: "Squad",
    age: (n) => `age ${n}`,
    views: { label: "Table view", all: "All", home: "Home", away: "Away", venueNote: "Home and away tables are ordered by points, goal difference, then goals scored; head-to-head is not applied because each side has only half its matches counted." },
    rank: { title: "Position match by match", help: "Point at the chart or use the arrow keys to step through matches.", first: "Match 1", last: (n) => `Match ${n}`, none: "",
      read: (n, date, r, score, opp, home, rank, pts) => `After match ${n} (${date}, ${r === "win" ? "beat" : r === "draw" ? "drew with" : "lost to"} ${opp} ${score} ${home ? "at home" : "away"}): position ${rank}, ${pts} points.`,
      summary: (best, worst, now) => `This season the team has been as high as position ${best} and as low as ${worst}, and is now ${now}. Positions use the table as it stood that day, so a side with a game in hand can dip for a while.` },
    strength: { title: "Attack and defence map", teamTitle: "Attack and defence", help: "Each dot is a team. Point at a dot or press Tab to read it.",
      axisX: ["scores less", "scores more"], axisY: ["concedes less", "concedes more"],
      corners: ["Tight defence, weak attack", "Strong attack, tight defence", "Weak on both", "Strong attack, open defence"],
      read: (name, a, c, ar, dr, n) => `${name}: ${pctWord(a, "scores", "scores", "scores about as much as")}${pctTailEn(a)} the average side (attack ranked ${ar} of ${n}), ${pctWord(c, "concedes", "concedes", "concedes about as much as the average")}${pctTailEn(c, false)} (defence ranked ${dr} of ${n}).`,
      table: "Show every team's figures", team: "Team", attack: "Attack", defence: "Goals conceded",
      note: (m, h, a) => `Calculated by Sports Finance Radar from the scores of ${m} finished matches: each figure is adjusted for opponent strength and home advantage (home sides average ${h} goals, away sides ${a}). 100% is the league's average team. Early in the season figures are pulled towards the average; they describe what has happened and do not separate skill from finishing luck.` },
    scorers: { title: "Top scorers", teamTitle: "Who scores for the team", player: "Player", team: "Team", goals: "Goals", played: "Played", perMatch: "Goals per match", share: "Share of team goals", last: (s) => `${s} season`, lastHelp: "league goals and appearances last season, across the leagues where Sports Finance Radar keeps scoring lists. Blank: the player was not on that season's scoring list.", lastCell: (g, p) => `${g} in ${p}`,
      shareHelp: "of all the goals the team has scored this season, the part scored by this player. The higher it is, the more the team leans on one person.",
      bar: (g, p) => (p ? `${g} goals, ${p} of them penalties` : `${g} goals`), penaltyKey: "The lighter part is goals from the penalty spot.",
      note: (d) => `Goals and appearances from football-data.org, updated ${d}. Goals per match and share of team goals are calculated by Sports Finance Radar; appearances include substitute appearances, so goals per match undersells players who often come off the bench.`,
      more: (n) => `Show ${n} more players` },
    ages: (mean, count, y, ya, o, oa) => `Average age ${mean}, across ${count} players with a known birth date. Youngest: ${y}, ${ya}. Oldest: ${o}, ${oa}.`,
    positions: { goalkeeper: "Goalkeepers", defender: "Defenders", midfielder: "Midfielders", forward: "Forwards", unknown: "Position unknown" },
    position_one: { goalkeeper: "Goalkeeper", defender: "Defender", midfielder: "Midfielder", forward: "Forward" },
    team: "Team",
    role: "Position",
    season: {
      title: "Season forecast",
      intro: () => `Radar AI simulates the rest of the season many times, then counts where every team finishes.`,
      columns: { expected: "Expected points", title: "Champions", top4: "Top 4", relegation: "Relegated" },
      note: "These are probabilities, not promises: 20% means it happens in about one season out of five like this one. The simulation has only been checked against eight past seasons, so treat it with care. Not betting advice.",
      updated: "Updated",
      races: { title: "Title race", relegation: "Relegation battle: chance of going down" },
      chartHelp: "Use the left and right arrow keys to step through dates.",
      table: "View the data table",
      date: "Date",
      backfilled: (d) => `Points up to ${d} were worked out afterwards, each using only results known by that date. They show what today's Radar AI would have said then, not forecasts published at the time.`,
    },
  },
};

const near = (v: number) => Math.abs(v - 1) < 0.005;
const pctWord = (v: number, more: string, less: string, same: string) => (near(v) ? same : v > 1 ? more : less);
const pctTail = (v: number) => (near(v) ? "" : ` ${Math.round(Math.abs(v - 1) * 100)}%`);
const pctTailEn = (v: number, than = true) => (near(v) ? "" : ` ${Math.round(Math.abs(v - 1) * 100)}% ${v > 1 ? "more" : "less"}${than ? " than" : ""}`);

export const footballText = (locale: Locale) => TEXT[locale];
