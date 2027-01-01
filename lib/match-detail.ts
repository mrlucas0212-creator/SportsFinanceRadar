/**
 * Chi tiết trận từ nguồn phụ (bảng `match_details`, 0069): sự kiện, cú sút, thống kê, đội hình. Hàm thuần, dùng chung cho Worker, máy chủ và trình duyệt.
 * Tỉ số của trang luôn lấy từ nguồn chính; chi tiết đến trước hay sau tỉ số đều có thể xảy ra, nên `matchBoard` khớp lại trước khi hiện.
 */
import type { KeyEvent } from "./live.ts";
export type Side = "home" | "away";
export type EventType = "goal" | "penalty" | "own" | "missed" | "yellow" | "red" | "sub" | "var";
/** `p`: cầu thủ (thay người: người rời sân). `q`: người kiến tạo, hay người vào sân. `pi`, `qi`: mã của nguồn, để lấy đúng một cách viết tên từ đội hình. */
export type DetailEvent = { m: number; x: number; t: EventType; s: Side; p: string | null; q: string | null; pi: number | null; qi: number | null };
export type ShotOutcome = "goal" | "saved" | "missed" | "blocked" | "post";
/** `z`: chỗ bóng nhắm tới trên khung thành, [cột -1..1, hàng 0 thấp | 1 cao]; null = nguồn không cho. */
export type Shot = { m: number; x: number; s: Side; o: ShotOutcome; z: [number, number] | null; p: string | null };
export type Player = { i: number | null; n: string; no: number | null };
export type Lineup = { formation: string | null; rows: Player[][]; bench: Player[] };
export const STATS = ["possession", "xg", "shots", "on", "big", "corners", "saves", "fouls", "offsides", "passes", "accuracy"] as const;
export type Stat = (typeof STATS)[number];
export type MatchDetail = { events: DetailEvent[]; stats: Partial<Record<Stat, [number, number]>> | null; shots: Shot[] | null; lineups: Record<Side, Lineup> | null; /** Phút thi đấu lúc nguồn trả lời. */ clock: number | null; at: string | null };

const TYPES: readonly string[] = ["goal", "penalty", "own", "missed", "yellow", "red", "sub", "var"];
const OUTCOMES: readonly string[] = ["goal", "saved", "missed", "blocked", "post"];
const int = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;
const text = (s: unknown) => (typeof s === "string" && s.trim() ? s.trim().slice(0, 80) : null);
const side = (s: unknown): s is Side => s === "home" || s === "away";

function lineup(x: unknown): Lineup | null {
  const l = x as Partial<Lineup> | null;
  const player = (y: unknown): Player[] => { const p = y as Partial<Player> | null, n = text(p?.n); return n ? [{ i: int(p!.i) ? p!.i : null, n, no: int(p!.no) ? p!.no : null }] : []; };
  if (!l || !Array.isArray(l.rows)) return null;
  const rows = l.rows.flatMap((r) => (Array.isArray(r) ? [r.flatMap(player)] : [])).filter((r) => r.length > 0);
  return rows.length === 0 ? null : { formation: text(l.formation), rows, bench: Array.isArray(l.bench) ? l.bench.flatMap(player) : [] };
}

/** Đọc một dòng của bảng hay câu trả lời của máy chủ. Phần nào sai dạng thì bỏ riêng phần đó; không còn gì thì null. */
export function parseDetail(x: unknown): MatchDetail | null {
  const d = x as Record<string, unknown> | null;
  if (!d || typeof d !== "object") return null;
  const list = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  const events = list(d.events).flatMap((e): DetailEvent[] => (e && int(e.m) && int(e.x) && TYPES.includes(e.t as string) && side(e.s) ? [{ m: e.m, x: e.x, t: e.t as EventType, s: e.s, p: text(e.p), q: text(e.q), pi: int(e.pi) ? e.pi : null, qi: int(e.qi) ? e.qi : null }] : []));
  const shots = Array.isArray(d.shots) ? list(d.shots).flatMap((s): Shot[] => {
    if (!s || !int(s.m) || !int(s.x) || !side(s.s) || !OUTCOMES.includes(s.o as string)) return [];
    const z = s.z as [number, number] | null;
    return [{ m: s.m, x: s.x, s: s.s, o: s.o as ShotOutcome, z: Array.isArray(z) && z.length === 2 && [-1, 0, 1].includes(z[0]) && [0, 0.5, 1].includes(z[1]) ? z : null, p: text(s.p) }];
  }) : null;
  const stats: MatchDetail["stats"] = {};
  for (const k of STATS) { const v = (d.stats as Record<string, unknown> | null)?.[k]; if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0)) stats[k] = v as [number, number]; }
  const l = d.lineups as Record<Side, unknown> | null, home = lineup(l?.home), away = lineup(l?.away);
  const out: MatchDetail = { events, shots: shots?.length ? shots : null, stats: Object.keys(stats).length ? stats : null, lineups: home && away ? { home, away } : null, clock: int(d.clock) ? d.clock : null, at: typeof d.at === "string" && Number.isFinite(Date.parse(d.at)) ? d.at : null };
  return out.events.length || out.shots || out.stats || out.lineups ? out : null;
}

export const isGoal = (t: EventType) => t === "goal" || t === "penalty" || t === "own";
export type BoardEvent = DetailEvent & { /** Chỗ trên trục thời gian, tính cả bù giờ. */ at: number; /** Tỉ số ngay sau sự kiện. */ score: [number, number] };
export type Board = {
  events: BoardEvent[]; shots: (Shot & { at: number })[]; /** Hết hiệp một trên trục. */ half: number; end: number; upTo: number;
  /** Số bàn theo tỉ số mà nguồn chưa cho người ghi. */ unnamed: [number, number];
};
const other = (s: Side): Side => (s === "home" ? "away" : "home");
const ENDS = [45, 90, 105, 120];

/** `score`: tỉ số từ nguồn chính. Bàn thắng nhiều hơn tỉ số thì bỏ bàn mới nhất (tỉ số chưa tới, hay bàn đã bị huỷ); ít hơn thì đếm vào `unnamed`, không tự điền. */
export function matchBoard(d: MatchDetail, score: readonly [number, number] | null, over: boolean): Board {
  const order = (a: { m: number; x: number }, b: { m: number; x: number }) => a.m - b.m || a.x - b.x;
  let events = d.events.toSorted(order);
  const count = (list: readonly DetailEvent[]): [number, number] => [list.filter((e) => isGoal(e.t) && e.s === "home").length, list.filter((e) => isGoal(e.t) && e.s === "away").length];
  const want = score ?? [0, 0], fits = (list: readonly DetailEvent[]) => count(list).every((n, i) => n === want[i]);
  // Nguồn có khi ghi bàn phản lưới cho đội của người đá phản: chỉ đổi bên khi đổi xong mới khớp đúng tỉ số.
  const swapped = events.map((e) => (e.t === "own" ? { ...e, s: other(e.s) } : e));
  if (!fits(events) && fits(swapped)) events = swapped;
  for (const s of ["home", "away"] as const) {
    let extra = count(events)[s === "home" ? 0 : 1] - want[s === "home" ? 0 : 1];
    for (let i = events.length - 1; i >= 0 && extra > 0; i--) if (isGoal(events[i]!.t) && events[i]!.s === s) { events = events.toSpliced(i, 1); extra--; }
  }
  const all = [...events, ...(d.shots ?? [])];
  // Mỗi hiệp dài thêm đúng số phút bù giờ đã thấy.
  const stoppage = new Map(ENDS.map((m) => [m, Math.max(0, ...all.filter((e) => e.m === m).map((e) => e.x))]));
  const at = (m: number, x: number) => m + x + ENDS.reduce((sum, e) => sum + (e < m ? stoppage.get(e)! : 0), 0);
  const last = Math.max(0, ...all.map((e) => at(e.m, e.x)));
  const end = Math.max(at(90, stoppage.get(90)!), last), clock = d.clock === null ? 0 : at(Math.min(d.clock, 120), 0);
  const running: [number, number] = [0, 0];
  const placed = events.map((e): BoardEvent => { if (isGoal(e.t)) running[e.s === "home" ? 0 : 1]++; return { ...e, at: at(e.m, e.x), score: [...running] }; });
  return { events: placed, shots: (d.shots ?? []).map((s) => ({ ...s, at: at(s.m, s.x) })).toSorted((a, b) => a.at - b.at), half: at(45, stoppage.get(45)!), end, upTo: over ? end : Math.min(end, Math.max(clock, last)), unnamed: [Math.max(0, want[0] - running[0]), Math.max(0, want[1] - running[1])] };
}

export const minuteText = (e: { m: number; x: number }) => `${e.m}${e.x > 0 ? `+${e.x}` : ""}’`;
/** Đồng hồ khi chạy lại trận: từ chỗ trên trục về phút thi đấu. */
export function clockText(at: number, half: number): string {
  if (at <= half) return at > 45 ? `45+${Math.ceil(at - 45)}’` : `${Math.floor(at)}’`;
  const m = at - (half - 45);
  return m > 90 ? `90+${Math.ceil(m - 90)}’` : `${Math.floor(m)}’`;
}

export type Marks = { goals: number; own: number; yellow: boolean; red: boolean; off: string | null; on: string | null };
export type Spot = Player & { side: Side; /** Phần trăm bề ngang và chiều dọc của nửa sân đội mình: dọc 0 là khung thành nhà. */ across: number; deep: number; line: number; marks: Marks };
/** Tên ngắn để ghi dưới áo: bỏ chữ cái viết tắt đầu, tên nhiều chữ thì lấy chữ cuối. */
export function shirtName(n: string): string {
  const words = n.replace(/^(\p{Lu}\.\s*)+/u, "").split(/\s+/);
  return words.length === 1 || words.join(" ").length <= 9 ? words.join(" ") : words.at(-1)!.length <= 2 ? words.slice(-2).join(" ") : words.at(-1)!;
}

/** Người ghi bàn và thẻ đỏ cho hàng của trận ở trang chủ: cùng cách khớp với tỉ số như trang trận. */
export const keyEvents = (d: MatchDetail, score: readonly [number, number] | null, over: boolean): KeyEvent[] =>
  matchBoard(d, score, over).events.flatMap((e) => (isGoal(e.t) || e.t === "red" ? [{ s: e.s === "home" ? 0 : 1, t: e.t as KeyEvent["t"], n: e.p && shirtName(e.p), m: minuteText(e) }] : []));

const same = (p: Player, name: string | null, id: number | null) => (p.i !== null && id !== null ? p.i === id : name !== null && p.n === name);
/** Vị trí đá chính theo sơ đồ, kèm bàn, thẻ, thay người tới thời điểm `upTo`. Đây là chỗ đứng trên sơ đồ, không phải vị trí thật trên sân. */
export function pitchSpots(l: Lineup, s: Side, events: readonly BoardEvent[], upTo: number): Spot[] {
  const seen = events.filter((e) => e.at <= upTo);
  return l.rows.flatMap((row, line) => row.map((p, i): Spot => {
    const marks: Marks = { goals: 0, own: 0, yellow: false, red: false, off: null, on: null };
    let now: Player = p;
    for (const e of seen) {
      // Phản lưới: người đá thuộc đội bên kia của đội được tính bàn.
      if (e.t === "own" ? e.s === s : e.s !== s) continue;
      if (e.t === "sub" && same(now, e.p, e.pi) && e.q) {
        marks.off = shirtName(now.n); marks.on = minuteText(e); marks.goals = 0; marks.own = 0; marks.yellow = false;
        now = l.bench.find((b) => same(b, e.q, e.qi)) ?? { i: e.qi, n: e.q, no: null };
      } else if (same(now, e.p, e.pi)) {
        if (e.t === "goal" || e.t === "penalty") marks.goals++;
        else if (e.t === "own") marks.own++;
        else if (e.t === "yellow") marks.yellow = true;
        else if (e.t === "red") marks.red = true;
      }
    }
    return { ...now, side: s, line, across: ((i + 1) / (row.length + 1)) * 100, deep: l.rows.length === 1 ? 50 : 7 + (line / (l.rows.length - 1)) * 79, marks };
  }));
}
/** Tên thống nhất với đội hình khi nguồn viết hai kiểu cho cùng một người. */
export function nameOf(d: MatchDetail, name: string | null, id: number | null): string | null {
  if (id === null || !d.lineups) return name;
  for (const l of [d.lineups.home, d.lineups.away]) { const p = [...l.rows.flat(), ...l.bench].find((y) => y.i === id); if (p) return p.n; }
  return name;
}

/** Còn có thể có chi tiết mới: từ một giờ trước trận tới bốn tiếng rưỡi sau. */
export const detailWindow = (kickoff: string, now: number) => now >= Date.parse(kickoff) - 3_600_000 && now <= Date.parse(kickoff) + 270 * 60_000;
export const detailPath = (id: number) => `/chi-tiet-tran/${id}`;
/** Bằng thời hạn ở lớp đệm biên (lib/edge-cache.ts). */
export const DETAIL_TTL = 45;

const percent = (l: "vi" | "en") => (n: number) => `${n.toLocaleString(l === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: 0 })}%`;
export const DETAIL_TEXT = {
  vi: {
    title: "Trung tâm trận đấu", jump: "Trận đấu", replay: "Xem lại trận trong 20 giây", stop: "Dừng", replaying: "Đang chạy lại", pitch: "Đội hình trên sân", bench: "Dự bị", moments: "Diễn biến", stats: "Thống kê trận", goalmouth: "Cú sút trúng đích",
    upTo: (m: number) => `Chi tiết tới phút ${m}`, expected: "Đội hình ra sân", half: "Nghỉ", goal: "VÀO!", nothing: "Chưa có bàn thắng, thẻ hay thay người.",
    types: { goal: "Bàn thắng", penalty: "Bàn từ phạt đền", own: "Phản lưới nhà", missed: "Hỏng phạt đền", yellow: "Thẻ vàng", red: "Thẻ đỏ", sub: "Thay người", var: "VAR xem lại" },
    outcomes: { goal: "Vào", saved: "Bị cản phá", missed: "Trượt", blocked: "Bị chặn", post: "Trúng khung" },
    assist: (n: string) => `kiến tạo: ${n}`, on: (n: string) => `Vào: ${n}`, off: (n: string) => `Ra: ${n}`,
    unnamed: (n: number, team: string) => `Nguồn chưa cho tên người ghi ${n} bàn của ${team}.`,
    stat: { possession: "Kiểm soát bóng", xg: "Bàn kỳ vọng (xG)", shots: "Dứt điểm", on: "Trúng đích", big: "Cơ hội lớn", corners: "Phạt góc", saves: "Cứu thua", fouls: "Phạm lỗi", offsides: "Việt vị", passes: "Đường chuyền", accuracy: "Chuyền chính xác" },
    shotNote: (n: number, all: number) => `Vẽ ${n} cú sút trúng đích trong ${all} lần dứt điểm, theo góc khung thành mà nguồn ghi. Quả bóng là bàn thắng, chấm tròn là bị cản phá.`,
    note: "Người ghi bàn, thẻ, thay người, đội hình và thống kê từ Highlightly, có thể chậm vài phút và được chỉnh sau trận. Chỗ đứng trên sân vẽ theo sơ đồ, không phải vị trí thật.", percent: percent("vi"),
  },
  en: {
    title: "Match centre", jump: "Match centre", replay: "Replay the match in 20 seconds", stop: "Stop", replaying: "Replaying", pitch: "On the pitch", bench: "Bench", moments: "Key moments", stats: "Match stats", goalmouth: "Shots on target",
    upTo: (m: number) => `Detail up to minute ${m}`, expected: "Starting line-ups", half: "HT", goal: "GOAL!", nothing: "No goals, cards or substitutions yet.",
    types: { goal: "Goal", penalty: "Penalty scored", own: "Own goal", missed: "Penalty missed", yellow: "Yellow card", red: "Red card", sub: "Substitution", var: "VAR check" },
    outcomes: { goal: "Goal", saved: "Saved", missed: "Off target", blocked: "Blocked", post: "Hit the frame" },
    assist: (n: string) => `assist: ${n}`, on: (n: string) => `On: ${n}`, off: (n: string) => `Off: ${n}`,
    unnamed: (n: number, team: string) => `The source has not named the scorer of ${n} ${team} ${n === 1 ? "goal" : "goals"}.`,
    stat: { possession: "Possession", xg: "Expected goals (xG)", shots: "Shots", on: "On target", big: "Big chances", corners: "Corners", saves: "Saves", fouls: "Fouls", offsides: "Offsides", passes: "Passes", accuracy: "Pass accuracy" },
    shotNote: (n: number, all: number) => `Shows ${n} on-target shots out of ${all}, by the part of the goal the source recorded. A ball is a goal, a dot is a save.`,
    note: "Scorers, cards, substitutions, line-ups and stats come from Highlightly. They can run a few minutes late and be revised after the match. Players are drawn by formation, not by where they actually stood.", percent: percent("en"),
  },
} as const;
