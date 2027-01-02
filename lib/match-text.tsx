import type { ReactNode } from "react";
import type { Backtest } from "./football";
import type { Locale } from "./i18n";
import type { Outcome } from "./match-view";
import { LEDGER_URL } from "./site";

type Names = { home: string; away: string };
type MatchText = {
  title: (n: Names) => string;
  description: (n: Names, date: string) => string;
  status: { finished: string; live: string; postponed: string; cancelled: string; awaiting: string; provisional: string };
  draw: string;
  layers: { data: string; model: string; mystic: string; scoring: string };
  jump: { label: string; summary: string; compare: string; past: string; scoring: string };
  dataNote: string;
  rows: { rank: string; points: string; form: string; scored: string; conceded: string; attack: string; defence: string; homeRecord: string; awayRecord: string; rest: string };
  days: (n: number) => string;
  noRank: string;
  record: (v: { won: number; drawn: number; lost: number }) => string;
  perMatch: (goals: number, played: number) => string;
  strength: (percent: number, rank: number, size: number) => string;
  strengthNote: string;
  meetings: string;
  compare: { title: string; rows: Record<"ppg" | "venue_ppg" | "scored" | "conceded" | "clean" | "blank", string>; lowBetter: string; note: string; read: (label: string, home: string, a: string, away: string, b: string) => string };
  recent: { title: (team: string) => string; home: string; away: string };
  past: {
    title: (season: string) => string;
    record: (n: number, names: { home: string; away: string }, w: number, d: number, l: number, gf: number, ga: number) => string;
    here: (home: string, n: number, w: number, d: number, l: number) => string;
    columns: { season: string; date: string; match: string };
    more: (n: number) => string;
    note: string;
  };
  barLabel: (n: Names, p: number[]) => string;
  range: { title: string; note: string };
  why: string;
  reasonIndex: (n: Names, home: { rating: number; sd: number }, away: { rating: number; sd: number }) => string;
  reasonGoals: (n: Names, home: string, away: string) => string;
  reasonScores: (list: string) => string;
  grid: { title: string; caption: (home: string, away: string) => string; cell: (home: string, h: number, away: string, a: number, pct: string) => string; note: (beyond: string) => string };
  reasonHistory: (seasons: number, matches: number) => string;
  /** Trận cúp liên giải: Index tính chung một bảng. */
  reasonShared: (leagues: number, domestic: number, cup: number) => string;
  trustTitle: string;
  trust: (b: Backtest) => string;
  /** Thành tích ở đúng mức nghiêng của trận này (số đã làm tròn phần trăm). */
  track: (from: number, to: number, hit: number, count: number) => string;
  notAdvice: string;
  locked: (when: ReactNode, hash: string) => ReactNode;
  modelPending: string;
  /** Trận dời ngày: bản khoá cho ngày cũ không còn được dùng. */
  replaced: (when: ReactNode) => ReactNode;
  /** Giải chỉ số liệu: nói thẳng là không có dự đoán, không hứa giờ khoá. */
  dataOnly: string;
  modelMissed: string;
  mysticLabel: string;
  mysticPending: string;
  mysticMissed: string;
  matchDay: (day: string, zone: string) => string;
  teamReading: (harmony: number, clash: number, counted: number) => string;
  harmony: string;
  clash: string;
  lean: (team: string | null) => string;
  conversion: (base: number[]) => string;
  scoringNote: string;
  sources: { model: string; mystic: string; baseline: string };
  scoringColumns: { source: string; gave: (result: string) => string; brier: string };
  result: (o: Outcome, n: Names) => string;
  upcomingTitle: string;
  allMatches: string;
  modelTag: string;
};

const fixed = (x: number, locale: Locale) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = (x: number, locale: Locale) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB");
const pct = (x: number, locale: Locale) => `${fixed(x * 100, locale)}%`;

const TEXT: Record<Locale, MatchText> = {
  vi: {
    title: (n) => `${n.home} – ${n.away}`,
    description: (n, date) => `${n.home} gặp ${n.away} ngày ${date}: số liệu trước trận, xác suất của Radar AI kèm lý do, và bài đọc ngày cho vui.`,
    status: { finished: "Kết thúc", live: "Đang đá", postponed: "Hoãn", cancelled: "Huỷ", awaiting: "Chờ kết quả", provisional: "Kết quả tạm ghi theo nguồn tỉ số trực tiếp, đang chờ nguồn chính xác nhận. Nếu khác, trang sẽ sửa và chấm lại dự đoán." },
    draw: "Hoà",
    layers: { data: "Số liệu", model: "Radar AI", mystic: "Huyền học", scoring: "Chấm điểm sau trận" },
    jump: { label: "Các phần của trang", summary: "Tóm tắt", compare: "So sánh", past: "Đối đầu", scoring: "Chấm điểm" },
    dataNote: "Tính từ các trận của mùa này đã xong trước giờ bóng lăn.",
    rows: { rank: "Hạng", points: "Điểm", form: "5 trận gần nhất", scored: "Bàn thắng", conceded: "Bàn thua", attack: "Sức công", defence: "Thủng lưới", homeRecord: "Trên sân nhà", awayRecord: "Trên sân khách", rest: "Số ngày từ trận gần nhất ở giải" },
    days: (n) => `${n} ngày`,
    noRank: "Chưa đá",
    record: (v) => `${v.won} thắng, ${v.drawn} hoà, ${v.lost} thua`,
    perMatch: (goals, played) => (played === 0 ? "0" : `${goals} (${fixed(goals / played, "vi")} mỗi trận)`),
    strength: (p, r, n) => `${p}% mức trung bình, hạng ${r}/${n}`,
    strengthNote: "Sức công và thủng lưới là số bàn đã chỉnh theo độ mạnh của đối thủ và sân nhà: 100% là đội trung bình của giải; sức công càng cao càng tốt, thủng lưới càng thấp càng tốt. Sports Finance Radar tính từ tỉ số các trận trước trận này.",
    meetings: "Đã gặp nhau mùa này",
    compare: {
      title: "So sánh hai đội mùa này",
      rows: { ppg: "Điểm mỗi trận", venue_ppg: "Điểm mỗi trận: chủ nhà ở sân nhà, khách ở sân khách", scored: "Bàn ghi mỗi trận", conceded: "Bàn thủng mỗi trận", clean: "Tỉ lệ trận giữ sạch lưới", blank: "Tỉ lệ trận không ghi bàn" },
      lowBetter: "thấp hơn là tốt",
      note: "Thanh dài hơn là số lớn hơn, mỗi dòng có thang riêng. Số in đậm là bên tốt hơn ở dòng đó. Tính từ tỉ số các trận của mùa này đã xong trước giờ bóng lăn.",
      read: (label, home, a, away, b) => `${label}: ${home} ${a}, ${away} ${b}`,
    },
    recent: { title: (t) => `5 trận gần nhất của ${t}`, home: "sân nhà", away: "sân khách" },
    past: {
      title: (season) => `Đối đầu ở giải từ mùa ${season}`,
      record: (n, names, w, d, l, gf, ga) => `${n} lần gặp: ${names.home} thắng ${w}, hoà ${d}, ${names.away} thắng ${l}; tổng tỉ số ${gf}–${ga}.`,
      here: (home, n, w, d, l) => `Riêng ${n} lần trên sân của ${home}: chủ nhà thắng ${w}, hoà ${d}, thua ${l}.`,
      columns: { season: "Mùa", date: "Ngày", match: "Trận" },
      more: (n) => `Xem thêm ${n} trận cũ hơn`,
      note: "Chỉ tính các trận ở giải này, tỉ số 90 phút, không gồm mùa đang đá. Vài trận là mẫu rất nhỏ, và đội hình đã thay đổi qua từng mùa.",
    },
    barLabel: (n, p) => `${n.home} thắng ${p[0]}%, hoà ${p[1]}%, ${n.away} thắng ${p[2]}%`,
    range: {
      title: "Con số có thể xê dịch tới đâu",
      note: "Vạch đứng là xác suất đã khoá. Dải màu là khoảng 90%: Radar Index chỉ là ước lượng sức mạnh, nếu nó lệch trong mức thường gặp thì xác suất nằm đâu đó trong dải. Dải không tính chấn thương và đội hình ra sân.",
    },
    why: "Vì sao ra con số này",
    reasonIndex: (n, h, a) =>
      `Radar Index, thước đo sức mạnh tính từ kết quả các trận: ${n.home} ${whole(h.rating, "vi")} (±${h.sd}), ${n.away} ${whole(a.rating, "vi")} (±${a.sd}). ` +
      (h.rating === a.rating ? "Hai đội ngang nhau" : `${h.rating > a.rating ? n.home : n.away} cao hơn ${whole(Math.abs(h.rating - a.rating), "vi")} điểm`) +
      `; ${n.home} được cộng thêm lợi thế sân nhà.`,
    reasonGoals: (n, h, a) => `Số bàn kỳ vọng: ${n.home} ${h}, ${n.away} ${a}.`,
    reasonScores: (list) => `Ba tỉ số dễ xảy ra nhất: ${list}.`,
    grid: {
      title: "Mọi tỉ số, theo Radar AI",
      caption: (h, a) => `Hàng là số bàn của ${h}, cột là số bàn của ${a}. Ô càng nổi so với nền, tỉ số càng dễ xảy ra.`,
      cell: (home, h, away, a, pct) => `${home} ${h}–${a} ${away}: ${pct}`,
      note: (b) => `Số trong ô là phần trăm, làm tròn. Ô viền đậm là tỉ số dễ xảy ra nhất. Các tỉ số có đội ghi từ 6 bàn chiếm ${b} còn lại. Bảng tính từ đúng bản dự đoán đã khoá ở trên, không tính lại sau giờ bóng lăn.`,
    },
    reasonHistory: (s, m) => `Tính từ ${whole(m, "vi")} trận của ${s} mùa gần nhất, gồm cả mùa này.`,
    reasonShared: (l, d, c) => `Tính chung một bảng từ ${whole(d, "vi")} trận của ${l} giải quốc nội và ${whole(c, "vi")} trận Champions League, gồm cả mùa này.`,
    trustTitle: "Tin được đến đâu",
    track: (from, to, hit, count) => `Riêng với những trận Radar AI nghiêng cỡ này (kết quả được đánh giá cao nhất ở mức ${from}–${to}%), kết quả đó đã xảy ra ${hit}% trong ${whole(count, "vi")} trận kiểm lại của mùa này.`,
    trust: (b) =>
      `Trên ${whole(b.matches, "vi")} trận ${b.competition} của các mùa ${b.seasons}, Radar AI chọn đúng kết quả ${pct(b.accuracy, "vi")} số trận, ` +
      `so với ${pct(b.baseline_accuracy, "vi")} nếu lúc nào cũng chọn chủ nhà. Radar AI vẫn kém mức dự báo của thị trường.`,
    notAdvice: "Đây là xác suất để hiểu trận đấu, không phải lời khuyên đặt cược.",
    locked: (when, hash) => (
      <>
        Khoá lúc {when}, trước giờ bóng lăn, và không sửa được sau đó. Mã băm: <span className="font-mono">{hash}</span>.{" "}
        <a className="underline" href={LEDGER_URL} rel="noopener">Tự kiểm trong sổ cái công khai</a>
      </>
    ),
    dataOnly: "Giải này hiện chỉ có lớp Số liệu. Radar AI chưa được kiểm trên giải này, nên trang không khoá dự đoán và không có bài đọc ngày cho trận này.",
    modelPending: "Radar AI khoá dự đoán khi còn khoảng 96 giờ tới giờ bóng lăn, để tính được những kết quả mới nhất.",
    replaced: (when) => <>Trận đã dời ngày. Bản dự đoán khoá lúc {when} cho ngày cũ không còn hiệu lực: nó vẫn nằm trong sổ cái công khai nhưng không được chấm.</>,
    modelMissed: "Trận này không có dự đoán nào của Radar AI được khoá trước giờ bóng lăn.",
    mysticLabel: "Cho vui. Phần này không phải số liệu. Chưa có bằng chứng nào cho thấy huyền học đoán được kết quả; Sports Finance Radar chấm công khai để mọi người tự thấy.",
    mysticPending: "Bài đọc ngày được khoá cùng lúc với Radar AI, khoảng 96 giờ trước giờ bóng lăn.",
    mysticMissed: "Trận này không có bài đọc ngày nào được khoá trước giờ bóng lăn.",
    matchDay: (day, zone) => `Ngày đá: ${day}, tính theo ngày tại nơi thi đấu (múi giờ ${zone}).`,
    teamReading: (h, c, n) => `${h} hợp ngày, ${c} xung ngày, trong ${n} cầu thủ có ngày sinh`,
    harmony: "Hợp ngày (tam hợp, lục hợp)",
    clash: "Xung ngày (lục xung, lục hại)",
    lean: (team) => (team ? `Bài đọc nghiêng về ${team}.` : "Bài đọc không nghiêng về bên nào."),
    conversion: (b) =>
      `Cách đổi ra con số: lấy mốc tần suất các trận đã đá (chủ nhà thắng ${b[0]}%, hoà ${b[1]}%, khách thắng ${b[2]}%) rồi đẩy về phía đội có nhiều cầu thủ hợp ngày hơn. ` +
      "Công thức do Sports Finance Radar đặt trước, không chỉnh theo kết quả. Cầu thủ chưa đủ 18 tuổi không được tính.",
    scoringNote: "Điểm Brier từ 0 tới 2, thấp hơn là tốt hơn. Một trận không nói lên điều gì; phải nhìn nhiều trận mới biết nguồn nào đáng tin.",
    sources: { model: "Radar AI", mystic: "Huyền học", baseline: "Mốc tần suất (không biết gì về hai đội)" },
    scoringColumns: { source: "Nguồn", gave: (r) => `Đã cho "${r}"`, brier: "Điểm Brier" },
    result: (o, n) => (o === "draw" ? "hoà" : `${o === "home" ? n.home : n.away} thắng`),
    upcomingTitle: "Trận sắp tới",
    allMatches: "Xem cả giải",
    modelTag: "Radar AI",
  },
  en: {
    title: (n) => `${n.home} v ${n.away}`,
    description: (n, date) => `${n.home} v ${n.away} on ${date}: pre-match numbers, Radar AI probabilities with the reasons behind them, and a just-for-fun day reading.`,
    status: { finished: "Full time", live: "In play", postponed: "Postponed", cancelled: "Cancelled", awaiting: "Awaiting result", provisional: "Provisional result from our live score source, awaiting confirmation from the main one. If they differ, we correct it and rescore the forecast." },
    draw: "Draw",
    layers: { data: "Data", model: "Radar AI", mystic: "Mystic layer", scoring: "Scored after the match" },
    jump: { label: "Sections of this page", summary: "Summary", compare: "Comparison", past: "Head to head", scoring: "Scoring" },
    dataNote: "From this season's matches that finished before kick-off.",
    rows: { rank: "Rank", points: "Points", form: "Last 5", scored: "Goals for", conceded: "Goals against", attack: "Attack", defence: "Conceding", homeRecord: "At home", awayRecord: "Away", rest: "Days since last league match" },
    days: (n) => (n === 1 ? "1 day" : `${n} days`),
    noRank: "Yet to play",
    record: (v) => `${v.won} won, ${v.drawn} drawn, ${v.lost} lost`,
    perMatch: (goals, played) => (played === 0 ? "0" : `${goals} (${fixed(goals / played, "en")} a match)`),
    strength: (p, r, n) => `${p}% of average, ranked ${r} of ${n}`,
    strengthNote: "Attack and conceding are goals adjusted for opponent strength and home advantage: 100% is the league's average team; higher attack is better, lower conceding is better. Calculated by Sports Finance Radar from scores before this match.",
    meetings: "Already met this season",
    compare: {
      title: "The two sides this season",
      rows: { ppg: "Points per match", venue_ppg: "Points per match: hosts at home, visitors away", scored: "Goals scored per match", conceded: "Goals conceded per match", clean: "Share of matches with a clean sheet", blank: "Share of matches without scoring" },
      lowBetter: "lower is better",
      note: "A longer bar is a bigger number; each row has its own scale. The bold figure is the better side on that row. From this season's scores before kick-off.",
      read: (label, home, a, away, b) => `${label}: ${home} ${a}, ${away} ${b}`,
    },
    recent: { title: (t) => `${t}: last 5 matches`, home: "home", away: "away" },
    past: {
      title: (season) => `League meetings since ${season}`,
      record: (n, names, w, d, l, gf, ga) => `${n} ${n === 1 ? "meeting" : "meetings"}: ${names.home} won ${w}, ${d} drawn, ${names.away} won ${l}; aggregate score ${gf}–${ga}.`,
      here: (home, n, w, d, l) => `In the ${n} at ${home}'s ground: the hosts won ${w}, drew ${d}, lost ${l}.`,
      columns: { season: "Season", date: "Date", match: "Match" },
      more: (n) => `Show ${n} older ${n === 1 ? "match" : "matches"}`,
      note: "League matches in this competition only, 90-minute scores, current season excluded. A handful of matches is a very small sample, and squads change from season to season.",
    },
    barLabel: (n, p) => `${n.home} win ${p[0]}%, draw ${p[1]}%, ${n.away} win ${p[2]}%`,
    range: {
      title: "How firm are these numbers?",
      note: "The upright mark is the locked probability. The shaded band is a 90% range: the Radar Index only estimates strength, and if it is off by a typical amount the probability sits somewhere in the band. Injuries and line-ups are not part of it.",
    },
    why: "Where the numbers come from",
    reasonIndex: (n, h, a) =>
      `Radar Index, a strength rating built from match results: ${n.home} ${whole(h.rating, "en")} (±${h.sd}), ${n.away} ${whole(a.rating, "en")} (±${a.sd}). ` +
      (h.rating === a.rating ? "The teams are level" : `${h.rating > a.rating ? n.home : n.away} are ${whole(Math.abs(h.rating - a.rating), "en")} points higher`) +
      `; ${n.home} also get home advantage.`,
    reasonGoals: (n, h, a) => `Expected goals: ${n.home} ${h}, ${n.away} ${a}.`,
    reasonScores: (list) => `The three most likely scores: ${list}.`,
    grid: {
      title: "Every scoreline, according to Radar AI",
      caption: (h, a) => `Rows are goals for ${h}, columns are goals for ${a}. The stronger the shade, the more likely the score.`,
      cell: (home, h, away, a, pct) => `${home} ${h}–${a} ${away}: ${pct}`,
      note: (b) => `Figures are rounded percentages. The outlined cell is the most likely score. Scores where a side gets six or more make up the remaining ${b}. The grid comes from the same locked prediction shown above and is not recalculated after kick-off.`,
    },
    reasonHistory: (s, m) => `Built from ${whole(m, "en")} matches across the last ${s} seasons, this one included.`,
    reasonShared: (l, d, c) => `Worked out in one shared table from ${whole(d, "en")} matches in ${l} domestic leagues and ${whole(c, "en")} Champions League matches, this season included.`,
    trustTitle: "How far to trust it",
    track: (from, to, hit, count) => `For matches where Radar AI leans about this much (top outcome rated ${from}–${to}%), that outcome happened ${hit}% of the time across ${whole(count, "en")} back-checked matches this season.`,
    trust: (b) =>
      `Over ${whole(b.matches, "en")} ${b.competition} matches in ${b.seasons}, Radar AI picked the right result ${pct(b.accuracy, "en")} of the time, ` +
      `against ${pct(b.baseline_accuracy, "en")} for always picking the home team. It is still less accurate than market forecasts.`,
    notAdvice: "These probabilities are for understanding the match. They are not betting advice.",
    locked: (when, hash) => (
      <>
        Locked at {when}, before kick-off, and cannot be edited afterwards. Hash: <span className="font-mono">{hash}</span>.{" "}
        <a className="underline" href={LEDGER_URL} rel="noopener">Check it in the public ledger</a>
      </>
    ),
    dataOnly: "This competition has the Data layer only for now. Radar AI has not been tested on it, so the site locks no forecast and no day reading for this match.",
    modelPending: "Radar AI locks its forecast about 96 hours before kick-off, so it can use the latest results.",
    replaced: (when) => <>This match has been moved to another day. The forecast locked at {when} for the old date no longer applies: it stays in the public ledger but is not scored.</>,
    modelMissed: "No Radar AI forecast was locked before kick-off for this match.",
    mysticLabel: "Just for fun. This is not data. There is no evidence that these traditions predict results; Sports Finance Radar scores them in public so you can see for yourself.",
    mysticPending: "The day reading is locked together with Radar AI, about 96 hours before kick-off.",
    mysticMissed: "No day reading was locked before kick-off for this match.",
    matchDay: (day, zone) => `Match day: ${day}, going by the date at the venue (${zone} time).`,
    teamReading: (h, c, n) => `${h} in harmony, ${c} clashing, out of ${n} players with a birth date`,
    harmony: "In harmony with the day",
    clash: "Clashing with the day",
    lean: (team) => (team ? `The reading leans towards ${team}.` : "The reading leans neither way."),
    conversion: (b) =>
      `How it becomes a number: start from how often each result has happened (home win ${b[0]}%, draw ${b[1]}%, away win ${b[2]}%), then push towards the side with more players in harmony with the day. ` +
      "Sports Finance Radar fixed the formula in advance and does not tune it to results. Players under 18 are left out.",
    scoringNote: "Brier scores run from 0 to 2 and lower is better. One match proves nothing; it takes many matches to see which source deserves trust.",
    sources: { model: "Radar AI", mystic: "Mystic layer", baseline: "Base rate (knowing nothing about the teams)" },
    scoringColumns: { source: "Source", gave: (r) => `Gave "${r}"`, brier: "Brier score" },
    result: (o, n) => (o === "draw" ? "draw" : `${o === "home" ? n.home : n.away} win`),
    upcomingTitle: "Upcoming matches",
    allMatches: "See the whole league",
    modelTag: "Radar AI",
  },
};

export const matchText = (locale: Locale) => TEXT[locale];
export const oneDecimal = fixed;
