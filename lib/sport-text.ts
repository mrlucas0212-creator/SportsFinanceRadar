import type { Locale } from "./i18n.ts";

/** Chữ của phần đa môn. Bản tiếng Anh viết riêng. */
export const SPORT_TEXT = {
  vi: {
    title: "Thể thao", hubTitle: "Bóng đá, bóng rổ, bóng chuyền", hubIntro: (l: number, s: number) => `${l} giải của ${s} môn: lịch thi đấu, kết quả từng hiệp, bảng xếp hạng và sức mạnh từng đội theo Radar AI.`,
    hubDesc: "Lịch, kết quả và bảng xếp hạng bóng đá, bóng rổ, bóng chuyền từ V.League tới NBA, kèm xác suất Radar AI đã khoá trước trận.",
    sportTitle: (n: string) => `${n}: lịch, kết quả, bảng xếp hạng`, sportDesc: (n: string, k: number) => `Theo dõi ${k} giải ${n.toLowerCase()} lớn: trận hôm nay, kết quả từng hiệp, bảng xếp hạng và xác suất Radar AI.`,
    leagueTitle: (n: string, y: string) => `${n} ${y}: lịch, kết quả, bảng xếp hạng`, leagueDesc: (n: string, y: string) => `Lịch thi đấu, kết quả từng hiệp và bảng xếp hạng ${n} mùa ${y}.`,
    board: "Trận quanh hôm nay", all: "Tất cả", live: "Đang đấu", next: "Sắp tới", done: "Kết quả", allLeagues: "Mọi giải", empty: "Không có trận nào trong mục này.",
    more: (n: number) => `Xem thêm ${n} trận`, leagues: (n: number) => `${n} giải`, games: (n: number) => `${n} trận`, withRadar: "Có Radar AI",
    status: { scheduled: "Chưa đấu", live: "Đang đấu", finished: "Kết thúc", postponed: "Hoãn", cancelled: "Huỷ" }, ot: "sau hiệp phụ", otNow: "· hiệp phụ", pen: "luân lưu", total: "Tổng",
    lead: "Diễn biến chênh lệch", leadNote: (t: string) => `Đường nằm trên: ${t} dẫn`, periods: "Tỉ số từng hiệp", radar: "Radar AI", locked: "khoá trước trận", draw: "Hoà", right: "Radar AI đoán đúng", wrong: "Radar AI đoán sai",
    standings: "Bảng xếp hạng", own: "Xếp theo tỉ lệ thắng, trang tự tính từ kết quả; không phải thứ hạng chính thức của giải.", pos: "Hạng", team: "Đội", played: "Trận", won: "Thắng", drawn: "Hoà", lost: "Thua", diff: "Hiệu số", points: "Điểm", rate: "Tỉ lệ thắng", form: "5 trận gần nhất", win: "thắng", loss: "thua",
    power: "Sức mạnh theo Radar AI", powerNote: (u: string) => `Mỗi thanh cho biết đội hơn hay kém một đội trung bình của giải bao nhiêu ${u} trên sân trung lập. Vạch mảnh là khoảng chưa chắc chắn.`, powerMore: (n: number) => `Xem đủ ${n} đội`,
    test: "Radar AI đáng tin tới đâu?", testText: (h: string, b: string, n: number) => `Thử trên ${n} trận của mùa gần nhất, là mùa không dùng để dạy Radar AI: đoán đúng ${h}, trong khi chỉ chọn theo sân nhà đúng ${b}.`,
    record: (h: number, n: number) => `Mùa này đã khoá và chấm ${n} trận, đúng ${h}.`, noRecord: "Dự đoán được khoá tối đa 48 giờ trước trận, không sửa. Bảng chấm hiện ra khi có trận khoá đầu tiên kết thúc.",
    dataOnly: "Giải này mới có số liệu. Radar AI chưa qua được phép thử ở đây nên trang không hiện xác suất.", spotlight: "Trận tâm điểm", favourite: (t: string, p: number) => `Radar AI nghiêng về ${t}: ${p}%`, margin: "Cơ hội thắng",
    fresh: "Kết quả cập nhật khoảng nửa giờ một lần. Giờ hiển thị theo máy của bạn.", advice: "Xác suất là ước tính để tham khảo, không phải lời khuyên.", source: "Số liệu trận đấu: Highlightly. Hình khiên do trang tự vẽ, không phải huy hiệu của đội.",
    season: "Mùa", progress: "Trận đã đấu trên số trận đã có lịch", other: "Giải khác cùng môn", football: "Mười giải bóng đá hàng đầu", moreFootball: "Thêm giải bóng đá", unit: { basketball: "điểm", "american-football": "điểm", rugby: "điểm", handball: "bàn", "ice-hockey": "bàn", football: "bàn", volleyball: "séc", baseball: "điểm chạy", cricket: "điểm chạy" }, round: "Vòng", home: "Trang chủ", open: "Mở chi tiết", power1: "Mạnh nhất lúc này",
  },
  en: {
    title: "Sports", hubTitle: "Football, basketball, volleyball", hubIntro: (l: number, s: number) => `${l} competitions across ${s} sports: fixtures, period-by-period scores, tables and Radar AI team strength.`,
    hubDesc: "Fixtures, results and tables for football, basketball and volleyball, from the V.League to the NBA, with Radar AI chances locked before each game.",
    sportTitle: (n: string) => `${n}: fixtures, results and tables`, sportDesc: (n: string, k: number) => `Follow ${k} major ${n.toLowerCase()} competitions: today's games, scores by period, tables and Radar AI chances.`,
    leagueTitle: (n: string, y: string) => `${n} ${y}: fixtures, results and table`, leagueDesc: (n: string, y: string) => `Fixtures, period-by-period results and the ${n} table for ${y}.`,
    board: "Games around today", all: "All", live: "Live", next: "Upcoming", done: "Results", allLeagues: "All competitions", empty: "Nothing to show here right now.",
    more: (n: number) => `Show ${n} more`, leagues: (n: number) => (n === 1 ? "1 competition" : `${n} competitions`), games: (n: number) => (n === 1 ? "1 game" : `${n} games`), withRadar: "Radar AI on",
    status: { scheduled: "Not started", live: "Live", finished: "Final", postponed: "Postponed", cancelled: "Cancelled" }, ot: "after overtime", otNow: "· overtime", pen: "penalties", total: "Total",
    lead: "How the lead moved", leadNote: (t: string) => `Above the line: ${t} ahead`, periods: "Score by period", radar: "Radar AI", locked: "locked before the game", draw: "Draw", right: "Radar AI got it right", wrong: "Radar AI missed",
    standings: "Table", own: "Ordered by win rate and worked out here from the results. This is not the league's official ranking.", pos: "Pos", team: "Team", played: "Played", won: "Won", drawn: "Drawn", lost: "Lost", diff: "Difference", points: "Points", rate: "Win rate", form: "Last five", win: "win", loss: "loss",
    power: "Radar AI team strength", powerNote: (u: string) => `How many ${u} better or worse each team is than an average side in this league, on neutral ground. The thin line shows how unsure we still are.`, powerMore: (n: number) => `Show all ${n} teams`,
    test: "How far can you trust it?", testText: (h: string, b: string, n: number) => `Tested on ${n} games from the latest season, which Radar AI never learned from: ${h} correct, against ${b} for simply following home advantage.`,
    record: (h: number, n: number) => `${h} of ${n} locked calls correct so far this season.`, noRecord: "Calls are locked up to 48 hours before a game and never edited. The scorecard appears once the first locked game is over.",
    dataOnly: "This competition has data only. Radar AI has not passed its test here, so we show no chances.", spotlight: "Game to watch", favourite: (t: string, p: number) => `Radar AI leans to ${t}: ${p}%`, margin: "Chance to win",
    fresh: "Results refresh about every half hour. Times are shown in your own time zone.", advice: "Chances are estimates for reference, not advice.", source: "Match data: Highlightly. The shields are our own drawings, not club badges.",
    season: "Season", progress: "Played, of games scheduled so far", other: "More in this sport", football: "The ten headline football competitions", moreFootball: "More football", unit: { basketball: "points", "american-football": "points", rugby: "points", handball: "goals", "ice-hockey": "goals", football: "goals", volleyball: "sets", baseball: "runs", cricket: "runs" }, round: "Round", home: "Home", open: "Open details", power1: "Strongest right now",
  },
} as const satisfies Record<Locale, unknown>;
export type SportText = (typeof SPORT_TEXT)[Locale];

/** Mùa đánh số theo năm bắt đầu ở phần lớn giải, theo năm kết thúc ở vài giải: lấy từ ngày trận đầu và trận cuối cho khỏi sai. */
export function seasonLabel(dates: readonly string[], season: number): string {
  if (dates.length === 0) return String(season);
  const years = dates.map((d) => Number(d.slice(0, 4))), lo = Math.min(...years), hi = Math.max(...years);
  return lo === hi ? String(lo) : `${lo}/${String(hi).slice(2)}`;
}
