import type { BoardFilter, BoardGroup, BoardMatch, BoardState, BoardTeam } from "./home-text.ts";
import { dayIn } from "./home-text.ts";
import type { Locale } from "./i18n.ts";

/**
 * Lịch cả mùa ở trang chủ. Trang dựng sẵn chỉ mang vài ngày quanh hôm nay; ngày khác thì trình duyệt tải tệp của tháng đó,
 * cũng dựng sẵn và phát tĩnh nên không tính vào hạn của Worker. Hàm thuần, dùng chung cho máy chủ và trình duyệt.
 */
const DAY = 86_400_000;
const dayAt = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(dayAt(day) + n * DAY).toISOString().slice(0, 10);

export const monthOf = (day: string) => day.slice(0, 7);
export const shiftMonth = (month: string, n: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
export const monthPath = (locale: Locale, month: string) => `/lich-thang/${locale}-${month}.json`;
/** Các ngày của tháng, tuần bắt đầu từ thứ Hai; ô trống đầu tháng là null. */
export function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`, lead = (new Date(dayAt(first)).getUTCDay() + 6) % 7;
  const days = Math.round((dayAt(`${shiftMonth(month, 1)}-01`) - dayAt(first)) / DAY);
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
}
/** Trận thuộc tệp của tháng: nới một ngày mỗi đầu (theo UTC), nên đủ mọi ngày của tháng ở mọi múi giờ, kể cả rạng sáng ngày kế. */
export const inMonthFile = (iso: string, month: string) => iso.slice(0, 10) >= addDays(`${month}-01`, -1) && iso.slice(0, 10) <= `${shiftMonth(month, 1)}-01`;

/** Số trận từng ngày của cả mùa, để biết ngày nào có trận mà chưa phải tải tệp tháng. */
export type SeasonDays = { from: string; n: number[] };
export function seasonDays(days: readonly string[]): SeasonDays | null {
  if (days.length === 0) return null;
  const from = days.reduce((a, b) => (b < a ? b : a)), to = days.reduce((a, b) => (b > a ? b : a));
  const n = Array<number>((dayAt(to) - dayAt(from)) / DAY + 1).fill(0);
  for (const d of days) n[(dayAt(d) - dayAt(from)) / DAY]! += 1;
  return { from, n };
}
export const countOn = (s: SeasonDays | null, day: string): number => s?.n[(dayAt(day) - dayAt(s.from)) / DAY] ?? 0;
export const lastDay = (s: SeasonDays) => addDays(s.from, s.n.length - 1);
export function monthsOf(s: SeasonDays | null): string[] {
  const out: string[] = [];
  if (s) for (let m = monthOf(s.from); m <= monthOf(lastDay(s)); m = shiftMonth(m, 1)) out.push(m);
  return out;
}
/** Ngày gần nhất có trận về phía trước (1) hay phía sau (-1); hết mùa thì null. */
export function nextBusy(s: SeasonDays | null, day: string, step: 1 | -1): string | null {
  if (!s) return null;
  const end = lastDay(s);
  for (let d = step > 0 ? [addDays(day, 1), s.from].sort()[1]! : [addDays(day, -1), end].sort()[0]!; d >= s.from && d <= end; d = addDays(d, step)) if (countOn(s, d) > 0) return d;
  return null;
}

/** Tệp tháng: đội viết một lần, trận trỏ tới theo số thứ tự. Nhỏ bằng khoảng nửa so với chép đội vào từng trận. */
type PackedMatch = Omit<BoardMatch, "home" | "away"> & { home: number; away: number };
export type MonthFile = { teams: BoardTeam[]; groups: (Omit<BoardGroup, "matches"> & { matches: PackedMatch[] })[] };
export function packMonth(groups: readonly BoardGroup[]): MonthFile {
  const teams: BoardTeam[] = [], at = new Map<string, number>();
  const put = (t: BoardTeam) => { const key = JSON.stringify(t); if (!at.has(key)) at.set(key, teams.push(t) - 1); return at.get(key)!; };
  return { groups: groups.filter((g) => g.matches.length > 0).map((g) => ({ ...g, matches: g.matches.map((m) => ({ ...m, home: put(m.home), away: put(m.away) })) })), teams };
}
/** Sai dạng thì null, để trang nói là chưa tải được thay vì hiện lịch thiếu. */
export function readMonth(x: unknown): BoardGroup[] | null {
  const f = x as Partial<MonthFile> | null;
  if (!f || !Array.isArray(f.teams) || !Array.isArray(f.groups)) return null;
  const teams = f.teams;
  if (!f.groups.every((g) => Array.isArray(g?.matches) && g.matches.every((m) => teams[m.home] && teams[m.away]))) return null;
  return f.groups.map((g) => ({ ...g, matches: g.matches.map((m) => ({ ...m, home: teams[m.home]!, away: teams[m.away]! })) }));
}
/** Ghép nhiều phần lịch, giữ thứ tự giải của phần đầu. Trận có ở hai phần thì lấy của phần đứng trước (phần dựng sẵn có thêm bài nhận định). */
export function mergeBoards(parts: readonly (readonly BoardGroup[])[]): BoardGroup[] {
  const out = new Map<string, BoardGroup>(), seen = new Set<number>();
  for (const g of parts.flat()) {
    const fresh = g.matches.filter((m) => !seen.has(m.id));
    for (const m of fresh) seen.add(m.id);
    const had = out.get(g.key);
    out.set(g.key, had ? { ...had, matches: [...had.matches, ...fresh].sort((a, b) => a.iso.localeCompare(b.iso) || a.id - b.id) } : { ...g, matches: fresh });
  }
  return [...out.values()];
}

const stateOf = (m: BoardMatch, states: ReadonlyMap<number, BoardState>): BoardState => (m.done ? "done" : states.get(m.id) ?? "next");
const keep = (groups: readonly BoardGroup[], test: (m: BoardMatch) => boolean) => groups.map((g) => ({ ...g, matches: g.matches.filter(test) })).filter((g) => g.matches.length > 0);

/** Mọi trận đang đá, bất kể ngày. Trận lăn bóng 22:00 vẫn đang đá khi đồng hồ người xem đã sang ngày mới. */
export const playingNow = (groups: readonly BoardGroup[], states: ReadonlyMap<number, BoardState>) => keep(groups, (m) => stateOf(m, states) === "live");

/** Từ nửa đêm tới trước giờ này của ngày kế vẫn là "đêm nay" với người thức xem. */
const DAWN = 6;
const hours = new Map<string, Intl.DateTimeFormat>();
const hourIn = (iso: string, zone: string) => {
  if (!hours.has(zone)) hours.set(zone, new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }));
  return Number(hours.get(zone)!.format(new Date(iso)));
};
/** Trận rạng sáng ngày kế. Bóng đá châu Âu đá lúc nửa đêm ở Việt Nam: người mở lịch tối thứ Sáu cần thấy cả trận 3 giờ sáng thứ Bảy. Trận chưa chốt giờ thì không biết có phải rạng sáng không. */
export function lateNight(groups: readonly BoardGroup[], day: string, zone: string, filter: BoardFilter, states: ReadonlyMap<number, BoardState>): BoardGroup[] {
  const next = addDays(day, 1);
  return keep(groups, (m) => m.confirmed && (filter === "all" || filter === stateOf(m, states)) && dayIn(m.iso, zone) === next && hourIn(m.iso, zone) < DAWN);
}

/** Xếp theo giờ bóng lăn thay vì theo giải. `name` là giờ; trận chưa chốt giờ xuống cuối. */
export function byTime(groups: readonly BoardGroup[], clock: (m: BoardMatch) => string, unknown: string): BoardGroup[] {
  const all = groups.flatMap((g) => g.matches).sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || a.iso.localeCompare(b.iso));
  return [...groupOn(all, (m) => (m.confirmed ? clock(m) : unknown))].map(([time, matches]) => ({ key: time, name: time, href: "", emblem: "", matches }));
}
/** Như `Map.groupBy`, thứ trình duyệt từ đầu 2024 trở về trước chưa có. */
export function groupOn<T>(list: readonly T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) { const k = key(x), had = out.get(k); if (had) had.push(x); else out.set(k, [x]); }
  return out;
}

/** Mấy trận sắp đá gần nhất, để mục Trực tiếp không trống khi chưa có trận nào. */
export const comingUp = (groups: readonly BoardGroup[], now: number, states: ReadonlyMap<number, BoardState>, limit = 5) =>
  groups.flatMap((g) => g.matches.map((m) => ({ m, league: g.name }))).filter(({ m }) => m.confirmed && !m.off && stateOf(m, states) === "next" && Date.parse(m.iso) > now).sort((a, b) => a.m.iso.localeCompare(b.m.iso) || a.m.id - b.m.id).slice(0, limit);

export type Clash = "top" | "bottom";
/** Trận hai đội cùng ở đỉnh hay cùng ở đáy bảng. Chỉ nói khi mỗi đội đã đá đủ số vòng để thứ hạng có nghĩa. */
export function clashOf(home: { rank: number; played: number } | undefined, away: { rank: number; played: number } | undefined, teams: number): Clash | null {
  if (!home || !away || teams < 10 || Math.min(home.played, away.played) < 8) return null;
  const worst = Math.max(home.rank, away.rank), best = Math.min(home.rank, away.rank);
  return worst <= 5 ? "top" : best > teams - 5 ? "bottom" : null;
}

/** Nguồn nhanh được hỏi khoảng mỗi phút; quá lâu không nghe gì thì đừng tự chạy đồng hồ tiếp. */
const DRIFT = 3;
/** Phút thi đấu để hiện: phút nguồn báo cộng thời gian đã trôi từ lúc nghe. Hết giờ chính thức của hiệp thì ghi 45+ hay 90+, không đoán phút bù giờ. */
export function minuteNow(clock: number, at: string, now: number): string {
  const gone = Math.floor((now - Date.parse(at)) / 60_000), m = clock + Math.min(DRIFT, Math.max(0, gone)), end = clock <= 45 ? 45 : clock <= 90 ? 90 : 120;
  return m > end || clock === end ? `${end}+’` : `${Math.max(1, m)}’`;
}

/** Bàn vừa vào, hay vừa bị huỷ, trong mấy phút gần đây. `side` là đội có tỉ số đổi. */
export type Flash = { kind: "goal" | "void"; side: 0 | 1 };
const FRESH = 3 * 60_000;
export function flashOf(moments: readonly { score: [number, number]; at: string }[] | undefined, now: number): Flash | null {
  const list = moments ?? [];
  for (let i = list.length - 1; i >= 0 && now - Date.parse(list[i]!.at) <= FRESH; i--) {
    const is = list[i]!.score, was = list[i - 1]?.score ?? [0, 0], side = is[0] !== was[0] ? 0 : 1;
    if (is[side] !== was[side]) return { kind: is[side] > was[side]! ? "goal" : "void", side };
  }
  return null;
}
