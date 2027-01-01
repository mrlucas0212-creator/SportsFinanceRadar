import type { DetailEvent, EventType, Lineup, MatchDetail, Shot, ShotOutcome, Side, Stat } from "../../../lib/match-detail.ts";

/** Gói mọi môn: bóng đá nằm dưới tiền tố `/football`. */
const BASE = "https://sports.highlightly.net/football";
/** Một lượt chạy của Worker hỏi tối đa vài lần. Hạn ngày do cơ sở dữ liệu giữ (`detail_plan`, 0069), vì Worker không nhớ gì giữa hai lượt. */
export const HIGHLIGHTLY_LIMITS = { per_minute: 240, per_day: 12 };

type Team = { id: number; name: string; shots?: { time?: string; outcome?: string; goalTarget?: string | null; playerName?: string | null }[] | null };
type RawEvent = { team: { id: number }; time: string; type: string; player: string | null; playerId: number | null; assist: string | null; substituted: string | null; assistingPlayerId: number | null };
type RawMatch = { id: number; date: string; state?: { clock?: number | null; description?: string | null; score?: { current?: string | null } | null }; homeTeam: Team; awayTeam: Team; events?: RawEvent[]; statistics?: { team: { id: number }; statistics: { displayName: string; value: number }[] }[] };
type RawPlayer = { id: number | null; name: string | null; number: number | null };
type RawSide = { formation: string | null; initialLineup: RawPlayer[][]; substitutes: RawPlayer[] };

const TYPE: Record<string, EventType> = {
  Goal: "goal", Penalty: "penalty", "Own Goal": "own", "Missed Penalty": "missed", "Yellow Card": "yellow", "Red Card": "red", Substitution: "sub",
  "VAR Goal Confirmed": "var", "VAR Goal Cancelled": "var", "VAR Goal Cancelled - Offside": "var", "VAR Penalty": "var", "VAR Penalty Cancelled": "var",
};
/** "45+1" hay "80'". Sai dạng thì null, không đoán. */
export function minute(time: string | undefined): { m: number; x: number } | null {
  const got = /^(\d{1,3})(?:\s*\+\s*(\d{1,2}))?['’]?$/.exec(time?.trim() ?? "");
  return got && Number(got[1]) <= 120 ? { m: Number(got[1]), x: Number(got[2] ?? 0) } : null;
}
function outcome(o: string | undefined): ShotOutcome | null {
  const s = o?.toLowerCase() ?? "";
  return /goal/.test(s) ? "goal" : /save/.test(s) ? "saved" : /block/.test(s) ? "blocked" : /post|bar|wood/.test(s) ? "post" : /miss|off|wide/.test(s) ? "missed" : null;
}
/** "High Left" → [-1, 1]. Chữ lạ thì null. */
function zone(t: string | null | undefined): [number, number] | null {
  const got = /^(low|mid|middle|high)\s+(left|cent(?:re|er)|right)$/i.exec(t?.trim() ?? "");
  if (!got) return null;
  return [{ l: -1, c: 0, r: 1 }[got[2]![0]!.toLowerCase()]!, { l: 0, m: 0.5, h: 1 }[got[1]![0]!.toLowerCase()]!];
}

/** Nguồn báo đã hết trận sau hai hiệp chính. */
export const overOf = (state: RawMatch["state"]): boolean => /^finished$/i.test(state?.description ?? "");
/** Tỉ số lúc đang đá. Hiệp phụ, luân lưu, hoãn hay chữ lạ thì null, để nguồn chính lo. Vừa xong trận thì vẫn tính là đang đá: kết thúc do nguồn chính báo. */
export function liveOf(state: RawMatch["state"]): { phase: "live" | "halftime"; score: [number, number] } | null {
  const phase = /^half[ -]?time$/i.test(state?.description ?? "") ? "halftime" : /^(first half|second half|finished)$/i.test(state?.description ?? "") ? "live" : null;
  const got = /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(state?.score?.current?.trim() ?? "");
  return phase && got ? { phase, score: [Number(got[1]), Number(got[2])] } : null;
}

export function mapDetail(x: RawMatch): Omit<MatchDetail, "lineups" | "at"> & { phase?: "live" | "halftime"; score?: [number, number]; done: boolean } {
  const side = (id: number): Side | null => (id === x.homeTeam.id ? "home" : id === x.awayTeam.id ? "away" : null);
  const events = (x.events ?? []).flatMap((e): DetailEvent[] => {
    const at = minute(e.time), t = TYPE[e.type], s = side(e.team.id);
    // Thay người: `player` là người rời sân, `substituted` là người vào.
    return at && t && s ? [{ ...at, t, s, p: e.player || null, q: (t === "sub" ? e.substituted : e.assist) || null, pi: e.playerId || null, qi: e.assistingPlayerId || null }] : [];
  });
  const shots = ([["home", x.homeTeam], ["away", x.awayTeam]] as const).flatMap(([s, team]) => (team.shots ?? []).flatMap((y): Shot[] => {
    const at = minute(y.time), o = outcome(y.outcome);
    return at && o ? [{ ...at, s, o, z: zone(y.goalTarget), p: y.playerName || null }] : [];
  }));
  const of = (s: Side, name: string) => x.statistics?.find((y) => side(y.team.id) === s)?.statistics.find((y) => y.displayName.toLowerCase() === name.toLowerCase())?.value ?? null;
  const pair = (f: (s: Side) => number | null): [number, number] | null => { const h = f("home"), a = f("away"); return h === null || a === null ? null : [h, a]; };
  const sum = (s: Side, ...names: string[]) => names.reduce<number | null>((n, k) => { const v = of(s, k); return n === null || v === null ? null : n + v; }, 0);
  const possession = pair((s) => of(s, "Possession"));
  const all: Record<Stat, [number, number] | null> = {
    possession: possession && possession[0] + possession[1] > 0 ? [Math.round(possession[0] * 100), 100 - Math.round(possession[0] * 100)] : null,
    xg: pair((s) => of(s, "Expected Goals")), shots: pair((s) => sum(s, "Shots on target", "Shots off target", "Blocked shots")), on: pair((s) => of(s, "Shots on target")),
    big: pair((s) => of(s, "Big Chances Created")), corners: pair((s) => of(s, "Corners")), saves: pair((s) => of(s, "Goalkeeper saves")), fouls: pair((s) => of(s, "Fouls")),
    offsides: pair((s) => of(s, "Offsides")), passes: pair((s) => of(s, "Total passes")),
    accuracy: pair((s) => { const good = of(s, "Successful passes"), n = of(s, "Total passes"); return good === null || !n ? null : Math.round((good / n) * 100); }),
  };
  const stats = Object.fromEntries(Object.entries(all).filter(([, v]) => v !== null)) as MatchDetail["stats"];
  return { events, shots: shots.length ? shots : null, stats: Object.keys(stats!).length ? stats : null, clock: x.state?.clock ?? null, done: overOf(x.state), ...liveOf(x.state) };
}

/** null: chưa công bố đủ mười một người cho cả hai đội. */
export function mapLineups(x: { homeTeam: RawSide; awayTeam: RawSide }): Record<Side, Lineup> | null {
  const one = (t: RawSide | undefined): Lineup | null => {
    const player = (p: RawPlayer) => (p.name ? [{ i: p.id, n: p.name, no: p.number }] : []);
    const rows = (t?.initialLineup ?? []).map((r) => r.flatMap(player)).filter((r) => r.length > 0);
    return rows.flat().length === 11 ? { formation: t!.formation, rows, bench: (t!.substitutes ?? []).flatMap(player) } : null;
  };
  const home = one(x.homeTeam), away = one(x.awayTeam);
  return home && away ? { home, away } : null;
}

export function createHighlightly({ api_key, acquire, fetch: doFetch = fetch }: { api_key: string; acquire: () => Promise<void>; fetch?: typeof fetch }) {
  if (!api_key) throw new Error("Thiếu khoá Highlightly");
  const call = async (path: string): Promise<unknown> => {
    await acquire();
    const res = await doFetch(BASE + path, { headers: { "x-rapidapi-key": api_key }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Highlightly trả ${res.status}`);
    return res.json();
  };
  return {
    async find(league: string, day: string) {
      const got = (await call(`/matches?${new URLSearchParams({ leagueId: league, date: day, limit: "100" })}`)) as { data?: RawMatch[] };
      if (!Array.isArray(got.data)) throw new Error("Highlightly trả về dữ liệu không đúng dạng");
      return got.data.map((m) => ({ key: String(m.id), home: String(m.homeTeam.id), away: String(m.awayTeam.id), at: m.date }));
    },
    /** Tỉ số, trạng thái và phút của mọi trận trong giải, một lời gọi. Trận chưa đá thì bỏ; trận ở trạng thái lạ thì gửi `phase` null để nhả quyền cho nguồn chính. */
    async board(league: string, day: string): Promise<BoardScore[]> {
      const got = (await call(`/matches?${new URLSearchParams({ leagueId: league, date: day, limit: "100" })}`)) as { data?: RawMatch[] };
      if (!Array.isArray(got.data)) throw new Error("Highlightly trả về dữ liệu không đúng dạng");
      return got.data.flatMap((m) => {
        if (/^not started$/i.test(m.state?.description ?? "")) return [];
        const now = liveOf(m.state), clock = m.state?.clock;
        return [{ key: String(m.id), phase: now?.phase ?? null, home: now?.score[0] ?? null, away: now?.score[1] ?? null, clock: Number.isInteger(clock) ? clock! : null, done: overOf(m.state) }];
      });
    },
    async detail(key: string) {
      const got = await call(`/matches/${encodeURIComponent(key)}`), one = (Array.isArray(got) ? got[0] : got) as RawMatch | undefined;
      if (!one?.homeTeam || !one.awayTeam) throw new Error("Highlightly không trả trận");
      return mapDetail(one);
    },
    lineups: async (key: string) => mapLineups((await call(`/lineups/${encodeURIComponent(key)}`)) as Parameters<typeof mapLineups>[0]),
  };
}
export type BoardScore = { key: string; phase: "live" | "halftime" | null; home: number | null; away: number | null; clock: number | null; done: boolean };
export type Highlightly = ReturnType<typeof createHighlightly>;
