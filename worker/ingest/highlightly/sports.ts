/**
 * Đọc trận và bảng xếp hạng của mọi môn từ Highlightly về một dạng chung. Hàm thuần, trừ `createSports`.
 * Không lấy ảnh và câu viết của nguồn, chỉ lấy dữ kiện.
 */
export type SportTeam = { key: string; name: string; short: string | null };
export type GameNote = { ot?: true; pen?: [number, number]; /** Cột cuối của `periods` là loạt luân lưu, vì tỉ số chung cuộc của nguồn đã tính cả loạt đó. */ so?: true; cr?: [string | null, string | null]; ov?: [string | null, string | null]; win?: "home" | "away"; fmt?: string };
export type SportGame = {
  key: string; home: SportTeam; away: SportTeam; at: string; status: "scheduled" | "live" | "finished" | "postponed" | "cancelled";
  round: string | null; hs: number | null; as: number | null; periods: [number, number][]; note: GameNote | null;
};
export type TableRow = { key: string; pos: number; p: number; w: number; d: number | null; l: number; f: number | null; a: number | null; pts: number | null; nrr?: number };
export type SportTable = { name: string; rows: TableRow[] }[];

/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu thô của nguồn, mỗi môn một dạng */
const PERIODS = ["q1", "q2", "q3", "q4", "firstPeriod", "secondPeriod", "thirdPeriod", "fourthPeriod", "overtimePeriod", "firstOvertimePeriod", "secondOvertimePeriod", "firstHalf", "secondHalf", "firstSet", "secondSet", "thirdSet", "fourthSet", "fifthSet", "overTime"];
const pair = (v: unknown): [number, number] | null => { const g = typeof v === "string" ? /^\s*(\d{1,4})\s*-\s*(\d{1,4})\s*$/.exec(v) : null; return g ? [Number(g[1]), Number(g[2])] : null; };
const sum = (x: unknown[]) => x.reduce<number>((s, v) => s + (typeof v === "number" ? v : 0), 0);
const zip = (h: unknown[], a: unknown[]): [number, number][] => Array.from({ length: Math.min(30, Math.max(h.length, a.length)) }, (_, i) => [Number(h[i] ?? 0), Number(a[i] ?? 0)]);

export function statusOf(text: unknown): SportGame["status"] {
  const s = String(text ?? "").toLowerCase();
  if (/not started|scheduled|to be announced|unknown|delayed|^$/.test(s)) return "scheduled";
  if (/postponed|suspended|interrupted/.test(s)) return "postponed";
  if (/cancel|abandon|walkover|no result/.test(s)) return "cancelled";
  return /finished|final|awarded|ended/.test(s) ? "finished" : "live";
}

const team = (t: any): SportTeam | null => (t?.id && (t.displayName || t.name) ? { key: String(t.id), name: String(t.displayName ?? t.name).slice(0, 120), short: t.abbreviation ? String(t.abbreviation).slice(0, 8) : null } : null);

/** null: thiếu đội, thiếu giờ, hoặc trận giao hữu trước mùa. */
export function mapGame(x: any): SportGame | null {
  const home = team(x?.homeTeam), away = team(x?.awayTeam), when = Date.parse(x?.startTime ?? x?.date ?? x?.startDate ?? "");
  if (!home || !away || home.key === away.key || !Number.isFinite(when) || !x.id || x.round === "preseason") return null;
  const s = x.state?.score, note: GameNote = {};
  let score: [number, number] | null = null, periods: [number, number][] = [], status = statusOf(x.state?.description);
  const cricket = x.state?.teams;
  if (cricket) {
    const text = (v: any) => (typeof v?.score === "string" ? v.score.slice(0, 40) : null), overs = (v: any) => /([\d.]+\/\d+) ov/.exec(v?.info ?? "")?.[1] ?? null;
    const runs = (v: string | null) => { const g = /(\d+)(?:\/\d+)?\s*$/.exec(v ?? ""); return g ? Number(g[1]) : null; };
    const h = text(cricket.home), a = text(cricket.away);
    if (h || a) { note.cr = [h, a]; note.ov = [overs(cricket.home), overs(cricket.away)]; }
    const hr = runs(h), ar = runs(a); if (hr !== null && ar !== null) score = [hr, ar];
    if (x.format) note.fmt = String(x.format).slice(0, 8);
    const w = String(x.state.winningTeamId ?? ""); if (w === home.key) note.win = "home"; else if (w === away.key) note.win = "away";
    if (status === "finished" && !score) status = "cancelled"; // trận bỏ vì mưa: không có tỉ số để hiện
  } else if (Array.isArray(s?.homeTeam) && Array.isArray(s?.awayTeam)) {
    periods = zip(s.homeTeam, s.awayTeam); if (periods.length) score = [sum(s.homeTeam), sum(s.awayTeam)];
  } else if (Array.isArray(s?.home?.innings)) {
    periods = zip(s.home.innings, s.away?.innings ?? []); score = pair(s.current);
  } else {
    score = pair(typeof s === "string" ? s : s?.current);
    if (s && typeof s === "object") periods = PERIODS.flatMap((k) => { const p = pair(s[k]); return p ? [p] : []; });
    const pen = pair(s?.penalties); if (pen) note.pen = pen;
  }
  if (/over ?time|extra time/i.test(String(x.state?.description)) || pair(s?.overtimePeriod) || pair(s?.firstOvertimePeriod) || (Array.isArray(s?.homeTeam) && s.homeTeam.length > 4)) note.ot = true;
  // Khúc côn cầu, bóng ném: nguồn cộng hiệp phụ hoặc loạt luân lưu vào tỉ số cuối mà không ghi thành một hiệp. Bù phần thiếu thành cột riêng, để cộng các cột ra đúng tỉ số.
  if (status === "finished" && score && periods.length && !Array.isArray(s?.homeTeam) && !s?.home) {
    const late = /penalt/i.test(String(x.state?.description)) || !!note.pen || !!pair(s?.overTime) || !!pair(s?.overtimePeriod);
    const rest: [number, number] = [score[0] - sum(periods.map((p) => p[0])), score[1] - sum(periods.map((p) => p[1]))];
    if ((late || note.ot) && rest[0] >= 0 && rest[1] >= 0 && rest[0] + rest[1] > 0) { periods.push(rest); if (late && score[0] !== score[1]) note.so = true; }
  }
  if (status === "scheduled" || status === "postponed") { score = null; periods = []; }
  if (status === "finished" && !score) return null;
  const round = x.round ?? x.stage ?? x.week;
  return { key: String(x.id), home, away, at: new Date(when).toISOString(), status, round: round === null || round === undefined ? null : String(round).slice(0, 60), hs: score?.[0] ?? null, as: score?.[1] ?? null, periods, note: Object.keys(note).length ? note : null };
}

const num = (v: unknown): number | null => { const n = typeof v === "string" ? Number(v.replace(/^\+/, "")) : v; return typeof n === "number" && Number.isFinite(n) ? n : null; };

/** Bảng của nguồn. Thiếu số trận thắng thua thì trả null để nơi gọi tự tính từ kết quả. */
export function mapTable(x: any): SportTable | null {
  if (!Array.isArray(x?.groups)) return null;
  const groups: SportTable = x.groups.flatMap((g: any) => {
    const rows = (g.standings ?? []).flatMap((r: any): TableRow[] => {
      const t = r.total ?? r, w = num(t.wins), l = num(t.loses), key = r.team?.id;
      if (!key || w === null || l === null) return [];
      const d = num(t.draws ?? r.ties);
      const nrr = num(r.netRunRate);
      return [{ key: String(key), pos: num(r.position) ?? 0, p: num(t.games ?? r.gamesPlayed ?? r.matchesPlayed) ?? w + l + (d ?? 0), w, d, l, f: num(t.scoredGoals ?? r.scoredGoals ?? r.scoredPoints), a: num(t.receivedGoals ?? r.receivedGoals ?? r.receivedPoints), pts: num(r.points), ...(nrr === null ? {} : { nrr }) }];
    }).sort((a: TableRow, b: TableRow) => a.pos - b.pos);
    return rows.length ? [{ name: String(g.name ?? g.groupName ?? "").replace(/\s*\d{2,4}\/\d{2,4}\s*$/, "").slice(0, 60), rows }] : [];
  });
  return groups.length ? groups : null;
}

/** Hơn ngần này đội thì xếp chung một bảng là vô nghĩa: NCAA có hơn 700 đội của nhiều hạng, hầu như không gặp nhau. */
const MOST_TEAMS = 40;
/** Tự xếp từ kết quả: theo tỉ lệ thắng, rồi hiệu số. Dùng cho giải nguồn không có bảng. Chỉ tính mùa chính khi nguồn có ghi, bỏ trận Ngôi sao. */
export function tableFrom(all: readonly Pick<SportGame, "home" | "away" | "status" | "hs" | "as" | "round">[]): SportTable | null {
  const main = all.filter((g) => g.round === "regular-season"), games = (main.length ? main : all).filter((g) => !/all-stars?$/i.test(g.home.name) && !/all-stars?$/i.test(g.away.name));
  const rows = new Map<string, TableRow>(), row = (k: string) => { let r = rows.get(k); if (!r) rows.set(k, (r = { key: k, pos: 0, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: null })); return r; };
  for (const g of games) if (g.status === "finished" && g.hs !== null && g.as !== null) for (const [k, f, a] of [[g.home.key, g.hs, g.as], [g.away.key, g.as, g.hs]] as const) {
    const r = row(k); r.p++; r.f! += f; r.a! += a; if (f > a) r.w++; else if (f < a) r.l++; else r.d!++;
  }
  const rate = (r: TableRow) => (r.w + r.d! / 2) / r.p, list = [...rows.values()].sort((x, y) => rate(y) - rate(x) || y.f! - y.a! - x.f! + x.a! || x.key.localeCompare(y.key));
  list.forEach((r, i) => { r.pos = i + 1; });
  if (list.every((r) => r.d === 0)) for (const r of list) r.d = null;
  return list.length && list.length <= MOST_TEAMS ? [{ name: "", rows: list }] : null;
}

export type SportsApi = { games(api: string, query: string, season: number, date?: string): Promise<SportGame[]>; table(api: string, query: string, season: number): Promise<SportTable | null>; calls(): number };
export class SportsBudget extends Error {}

export function createSports({ api_key, acquire, budget, fetch: get = fetch }: { api_key: string; acquire: () => Promise<void>; budget: number; fetch?: typeof fetch }): SportsApi {
  let used = 0;
  const ask = async (path: string): Promise<any> => {
    for (let n = 1; ; n++) {
      if (used >= budget) throw new SportsBudget(`Hết ${budget} lượt của lượt chạy này`);
      used++; await acquire();
      const res = await get(`https://sports.highlightly.net${path}`, { headers: { "x-rapidapi-key": api_key }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
      if (res?.ok) return res.json();
      // Máy chủ nguồn thỉnh thoảng rớt vài giây (525). Lỗi khoá hay hết hạn thì hỏi lại cũng vô ích.
      if (n >= 3 || (res && res.status < 500)) throw new Error(`Highlightly ${path.split("?")[0]}: ${res?.status ?? "không trả lời"}`);
      await new Promise((r) => setTimeout(r, 1500 * n));
    }
  };
  return {
    calls: () => used,
    async games(api, query, season, date) {
      const out = new Map<string, SportGame>();
      for (let offset = 0; offset < 4000; offset += 100) {
        const x = await ask(`/${api}/matches?${query}&season=${season}${date ? `&date=${date}` : ""}&limit=100&offset=${offset}`);
        if (!Array.isArray(x?.data)) throw new Error(`Highlightly ${api}: dữ liệu lạ`);
        for (const raw of x.data) { const g = mapGame(raw); if (g) out.set(g.key, g); }
        if (x.data.length < 100 || offset + 100 >= (x.pagination?.totalCount ?? 0)) break;
      }
      return [...out.values()];
    },
    // Bốn giải Mỹ trả bảng theo dạng khác, thiếu ổn định: để nơi gọi tự tính.
    async table(api, query, season) { return query.startsWith("leagueId=") ? mapTable(await ask(`/${api}/standings?${query}&season=${season}`).catch((e: unknown) => { if (e instanceof SportsBudget) throw e; return null; })) : null; },
  };
}
