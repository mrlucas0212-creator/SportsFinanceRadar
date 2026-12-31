import type { Match } from "./football-view.ts";
import type { Locale } from "./i18n.ts";
import type { LeagueKey } from "./leagues.ts";

/** Câu hỏi của mùa: mỗi câu là một trang, đáp án là các đội kèm xác suất từ mô phỏng mùa. */
export const KINDS = ["title", "top4", "relegation"] as const;
export type QuestionKind = (typeof KINDS)[number];
export type Question = { id: number; kind: QuestionKind; slug: Record<Locale, string>; title: Record<Locale, string>; season_id: number; league: LeagueKey };

const ROOT: Record<Locale, string> = { vi: "du-bao", en: "forecasts" };
export const questionPath = (locale: Locale, q?: Pick<Question, "slug">) => `/${locale}/${ROOT[locale]}${q ? `/${q.slug[locale]}` : ""}`;

export type Run = { id: number; as_of: string; iterations: number };
const DAY = 86_400_000;

/**
 * Lần mô phỏng để so với lần mới nhất: lần gần nhất đã cách ít nhất `days` ngày. Lần đó cũ hơn mốc quá `slack` ngày thì không so,
 * để chữ "7 ngày" không bao giờ chỉ một khoảng dài hơn hẳn.
 */
export function baseline(runs: Run[], days: number, slack = 3): Run | null {
  const sorted = [...runs].sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of));
  const latest = sorted[0];
  if (!latest) return null;
  const cut = Date.parse(latest.as_of) - days * DAY;
  const found = sorted.find((r) => Date.parse(r.as_of) <= cut);
  return found && Date.parse(found.as_of) >= cut - slack * DAY ? found : null;
}

/** `change`: hiệu xác suất so với lần để so; null khi chưa có lần nào đủ xa hoặc đội chưa có ở lần đó. */
export type Line = { team_id: number; p: number; change: number | null };
export function lines(now: Map<number, number>, before: Map<number, number> | null): Line[] {
  return [...now].map(([team_id, p]) => ({ team_id, p, change: before?.has(team_id) ? p - before.get(team_id)! : null })).sort((a, b) => b.p - a.p || a.team_id - b.team_id);
}

/**
 * Thay đổi theo điểm phần trăm nguyên, đúng bằng hiệu của hai con số đang hiện. Làm tròn riêng phần hiệu thì
 * trang ghi "28% từ 20%, tăng 7", người đọc trừ lại sẽ thấy sai.
 */
export const shownPoints = (l: Pick<Line, "p" | "change">): number => (l.change === null ? 0 : Math.round(l.p * 100) - Math.round((l.p - l.change) * 100));

/** Dưới ba điểm phần trăm thì người đọc không thấy khác, không gọi là thay đổi. */
export const MOVE_FLOOR = 0.03;
/**
 * Sai số chuẩn của hiệu hai xác suất, mỗi cái đếm từ `iterations` lần mô phỏng độc lập. Thay đổi phải vượt ba lần sai số này:
 * mỗi trang có vài chục đội, nếu chỉ đòi hai lần thì tuần nào cũng có đội "đổi" chỉ vì ngẫu nhiên.
 */
export const noise = (p: number, before: number, iterations: number) => Math.sqrt((p * (1 - p) + before * (1 - before)) / iterations);
export type Mover = Line & { change: number };
export const movers = (list: Line[], limit = 3, iterations = 10_000): Mover[] =>
  list.filter((l): l is Mover => l.change !== null && Math.abs(l.change) >= Math.max(MOVE_FLOOR, 3 * noise(l.p, l.p - l.change, iterations))).sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.team_id - b.team_id).slice(0, limit);

/** Trang câu hỏi nêu tối đa chừng này đội; việc nạp tính lời giải thích cho đúng những đội đó. */
export const MOVERS_SHOWN = 4;

/** Phần thay đổi do trận của chính đội và do trận của các đội khác, tính bằng xác suất; `since` là mốc của lần mô phỏng đem so. */
export type Moved = { since: string; own: number; others: number };
/** Hai phần lệch con số đang hiện quá mức này thì không phải cùng một phép so, không hiện. */
const SPLIT_SLACK = 0.015;
/** Hai phần theo điểm phần trăm nguyên, cộng lại đúng bằng thay đổi đang hiện. Null khi chưa có, hoặc được tính cho một mốc khác. */
export function splitOf(moved: Moved | undefined, line: Pick<Mover, "p" | "change">, before: string | null): { own: number; others: number } | null {
  if (!moved || !before || Date.parse(moved.since) !== Date.parse(before) || Math.abs(moved.own + moved.others - line.change) > SPLIT_SLACK) return null;
  const own = Math.round(moved.own * 100) || 0;
  return { own, others: shownPoints(line) - own };
}

/** Trận đã xong của một đội, bóng lăn trong khoảng (from, to]. */
export const playedBetween = (matches: Match[], teamId: number, from: string, to: string) =>
  matches.filter((m) => m.status === "finished" && m.home_score !== null && m.away_score !== null && (m.home_team_id === teamId || m.away_team_id === teamId)
    && Date.parse(m.kickoff_at) > Date.parse(from) && Date.parse(m.kickoff_at) <= Date.parse(to));

/** Một trận viết từ phía đội đang nói tới: "thắng Leeds United 2–0". Chỉ thuật lại kết quả, không nói đó là nguyên nhân. */
export function resultLine(locale: Locale, teamId: number, m: Match, nameOf: (id: number) => string): string {
  const home = m.home_team_id === teamId;
  const [own, other] = home ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!];
  const outcome = own > other ? "win" : own < other ? "loss" : "draw";
  const verb = { vi: { win: "thắng", draw: "hoà", loss: "thua" }, en: { win: "beat", draw: "drew with", loss: "lost to" } }[locale][outcome];
  return `${verb} ${nameOf(home ? m.away_team_id : m.home_team_id)} ${own}–${other}`;
}

/** Số ngày giữa hai lần tính, để nhãn nói đúng khoảng thật (thường là 7, có thể tới 10). */
export const daysBetween = (from: string, to: string) => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / DAY));

export const percent = (p: number) => (p <= 0 ? "0%" : p < 0.01 ? "<1%" : p > 0.99 && p < 1 ? ">99%" : `${Math.round(p * 100)}%`);
/** Điểm phần trăm, có dấu: "+5", "−3". */
export const signedPoints = (change: number) => {
  const n = Math.round(change * 100);
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
};

export const QUESTION_TEXT = {
  vi: {
    nav: "Dự báo", title: "Dự báo cả mùa", metaTitle: "Dự báo cả mùa: vô địch, top 4, xuống hạng", layer: "Radar AI",
    description: "Đội nào vô địch, vào top 4, xuống hạng ở năm giải hàng đầu châu Âu: xác suất từ mô phỏng phần còn lại của mùa, cập nhật sau mỗi vòng đấu.",
    intro: "Mỗi câu hỏi là một trang: xác suất của từng đội, con số đã đổi ra sao theo thời gian và những trận vừa đá trong khoảng đó. Mọi con số do Sports Finance Radar tính từ mô phỏng, không phải tỷ lệ cược.",
    kinds: { title: "Vô địch", top4: "Top 4", relegation: "Xuống hạng" } as Record<QuestionKind, string>,
    movers: "Thay đổi lớn nhất tuần qua", moversIn: (d: number) => `Thay đổi lớn nhất trong ${d} ngày`, noMovers: "Tuần qua chưa có con số nào đổi từ 3 điểm phần trăm trở lên.",
    days: (d: number) => `${d} ngày`, changeAria: (n: string, d: number) => `${n} điểm phần trăm trong ${d} ngày`, all: "Tất cả dự báo", cupTitle: (season: string) => `Đội nào vô địch Champions League ${season}?`, open: "Xem đủ các đội",
    lead: (a: string, pa: string, rest: string[]) => `Khả năng cao nhất thuộc về ${a} với ${pa}${rest.length ? `, tiếp theo là ${rest.join(" và ")}` : ""}.`,
    basis: () => "Con số lấy từ mô phỏng phần còn lại của mùa, cập nhật",
    many: "Câu hỏi này có nhiều đáp án đúng, nên các con số cộng lại lớn hơn 100%.",
    chart: "Con số đã đổi ra sao", chartHelp: "Dùng phím mũi tên trái, phải để xem từng ngày.", tableLabel: "Bảng số", date: "Ngày",
    backfilled: (date: string) => `Các điểm trước ${date} được tính lại sau bằng đúng cách tính hiện nay, không phải con số đã công bố lúc đó.`,
    why: "Trong khoảng đó", whyNote: "Đây là các trận đã đá giữa hai lần tính, không phải lời giải thích nhân quả: kết quả của đối thủ cũng làm con số đổi.",
    split: (own: string, others: string) => own === "0" ? "Gần như toàn bộ thay đổi đến từ trận của các đội khác."
      : others === "0" ? "Gần như toàn bộ thay đổi đến từ trận của chính đội."
      : `Trận của chính đội: ${own} điểm phần trăm. Trận của các đội khác: ${others}.`,
    splitNote: "Cách tách: Radar AI tính lại cả mùa như thể trận của đội, rồi trận của các đội khác, chưa đá, và so với con số hiện tại. Phép tính chỉ biết kết quả các trận, không biết chấn thương hay chuyển nhượng.",
    none: "chưa đá trận nào", from: (p: string) => `từ ${p}`,
    table: "Mọi đội", cols: { team: "Đội", p: "Xác suất", played: "Trận trong khoảng đó" },
    record: "Radar AI này đã đúng sai thế nào", method: "Cách tính", league: (name: string) => `Trang ${name}`, others: "Câu hỏi khác của giải",
    empty: "Chưa có lần mô phỏng nào để hiện.",
  },
  en: {
    nav: "Forecasts", title: "Season forecasts", metaTitle: "Season forecasts: title, top four, relegation", layer: "Radar AI",
    description: "Who wins the title, finishes in the top four or goes down in Europe's five biggest leagues: probabilities from simulating the rest of the season, updated after every round.",
    intro: "Each question has its own page: every team's probability, how it has moved over time and the matches played in between. Every number is computed by Sports Finance Radar from simulations. These are not betting odds.",
    kinds: { title: "Title", top4: "Top four", relegation: "Relegation" } as Record<QuestionKind, string>,
    movers: "Biggest moves this week", moversIn: (d: number) => `Biggest moves in ${d} days`, noMovers: "Nothing has moved by 3 percentage points or more in the last week.",
    days: (d: number) => `${d} days`, changeAria: (n: string, d: number) => `${n} percentage points in ${d} days`, all: "All forecasts", cupTitle: (season: string) => `Who wins the ${season} Champions League?`, open: "See every team",
    lead: (a: string, pa: string, rest: string[]) => `Most likely: ${a} on ${pa}${rest.length ? `, followed by ${rest.join(" and ")}` : ""}.`,
    basis: () => "From simulations of the rest of the season, updated",
    many: "This question has more than one right answer, so the numbers add up to more than 100%.",
    chart: "How the numbers have moved", chartHelp: "Use the left and right arrow keys to step through the days.", tableLabel: "Data table", date: "Date",
    backfilled: (date: string) => `Points before ${date} were recomputed later with today's method. They are not the numbers published at the time.`,
    why: "In that time", whyNote: "These are the matches played between the two runs, not a causal explanation: rivals' results move the numbers too.",
    split: (own: string, others: string) => own === "0" ? "Almost all of the move comes from other teams' matches."
      : others === "0" ? "Almost all of the move comes from the team's own matches."
      : `The team's own matches: ${own} percentage points. Other teams' matches: ${others}.`,
    splitNote: "How we split it: Radar AI reruns the season as if the team's matches, then everyone else's, had not been played, and compares that with today's number. It only knows results, not injuries or transfers.",
    none: "no match played", from: (p: string) => `from ${p}`,
    table: "Every team", cols: { team: "Team", p: "Probability", played: "Matches in that time" },
    record: "How Radar AI has scored so far", method: "How it works", league: (name: string) => `${name} page`, others: "Other questions for this league",
    empty: "No simulation to show yet.",
  },
} as const;
