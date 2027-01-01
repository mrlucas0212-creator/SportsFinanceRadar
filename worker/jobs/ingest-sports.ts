import { applyMargin, newSeason, predictMargin, type MarginRating } from "../../packages/engine/match/margin.ts";
import type { MarginLeague } from "../../packages/engine/match/margin-leagues.ts";
import { SportsBudget, tableFrom, type SportGame, type SportsApi, type SportTable, type TableRow } from "../ingest/highlightly/sports.ts";

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Mỗi giải nạp lại cả mùa một lần mỗi ngày: lịch đổi, trận dời. Giữa hai lần đó chỉ hỏi ngày đang có trận. */
const FULL_EVERY = 20 * HOUR;
/** Trận chưa có kết quả sau ngần này thì thôi hỏi theo ngày, để lượt nạp cả mùa lo. */
const CHASE = 30 * HOUR;
/** Khoá dự đoán khi còn dưới hai ngày. Đội cần đủ số trận trong mùa này hoặc có mùa trước. */
export const LOCK_BEFORE = 48 * HOUR;
const HISTORY = 3;
/** Nguồn trộn mùa trước vào mùa này: bỏ phần nằm trước quãng nghỉ dài. */
const MIXED = new Set(["league-one"]);

export type League = { id: number; slug: string; sport: string; api: string; api_query: string; season: number; history: number[]; refreshed_at: string | null; /** Bản Radar AI đang hiện trên trang. */ radar_version?: number | null };
export type DbGame = { id: number; season: number; provider_key: string; home_team_id: number; away_team_id: number; starts_at: string; status: SportGame["status"]; home_score: number | null; away_score: number | null };
export type Prediction = { game_id: number; version: number; home: number; draw: number; away: number; margin: number };
export type Scored = Prediction & { home_score: number; away_score: number };
export type SportsStore = {
  leagues(): Promise<League[]>;
  /** Giải có trận chưa xong, bắt đầu trong khoảng này. */
  due(from: string, to: string): Promise<{ league_id: number; starts_at: string }[]>;
  /** Ghi đội rồi ghi trận; trả mã đội theo khoá của nguồn. */
  save(league: League, season: number, games: SportGame[]): Promise<Map<string, number>>;
  /** Sau khi nạp cả mùa: trận nguồn không còn trả về (trùng, đổi mã, giao hữu) thì ghi là huỷ; trang không hiện trận huỷ. Không đụng trận đã khoá dự đoán. */
  retire(league: number, season: number, keep: ReadonlySet<string>): Promise<number>;
  teamIds(api: string, keys: string[]): Promise<Map<string, number>>;
  games(league: number, seasons: number[]): Promise<DbGame[]>;
  update(league: number, change: { season?: number; history?: number[]; standings?: unknown; radar?: unknown; refreshed_at?: string }): Promise<void>;
  predicted(ids: number[]): Promise<Set<number>>;
  lock(rows: Prediction[]): Promise<void>;
  scored(league: number, season: number): Promise<Scored[]>;
  power(league: number, rows: { team_id: number; value: number; sd: number }[]): Promise<void>;
};

export function currentPart(games: SportGame[], now: number): SportGame[] {
  const list = [...games].sort((a, b) => a.at.localeCompare(b.at));
  let from = 0;
  for (let i = 1; i < list.length; i++) if (Date.parse(list[i]!.at) - Date.parse(list[i - 1]!.at) > 60 * DAY && Date.parse(list[i]!.at) <= now + 30 * DAY) from = i;
  return list.slice(from);
}

/** NBA: nguồn không ghi trận nào là giao hữu trước mùa. Lịch các mùa đều có quãng nghỉ từ ba ngày giữa hai phần, trong tháng 10: bỏ phần nằm trước quãng nghỉ cuối cùng đó. */
export function withoutPreseason(games: SportGame[]): SportGame[] {
  const list = [...games].sort((a, b) => a.at.localeCompare(b.at));
  let from = 0;
  for (let i = 1; i < list.length; i++) if (list[i]!.at.slice(5, 7) === "10" && Date.parse(list[i]!.at) - Date.parse(list[i - 1]!.at) > 2.5 * DAY) from = i;
  return list.slice(from);
}

/** Nguồn có lúc ghi một đội bằng hai mã, một ở lịch và một ở bảng. Nhận ra đội khi chỉ một đội có đúng số trận, thắng, thua, ghi và bị ghi như dòng đó; không thì thôi, không đoán. */
export function sameRecord(row: TableRow, games: readonly DbGame[]): number | null {
  if (row.f === null || row.a === null || row.p === 0) return null;
  const sums = new Map<number, [number, number, number, number, number]>();
  for (const g of games) if (g.status === "finished" && g.home_score !== null && g.away_score !== null) for (const [t, f, a] of [[g.home_team_id, g.home_score, g.away_score], [g.away_team_id, g.away_score, g.home_score]] as const) {
    const s = sums.get(t) ?? [0, 0, 0, 0, 0];
    sums.set(t, [s[0] + 1, s[1] + Number(f > a), s[2] + Number(f < a), s[3] + f, s[4] + a]);
  }
  const want = [row.p, row.w, row.l, row.f, row.a].join(), found = [...sums].filter(([, s]) => s.join() === want);
  return found.length === 1 ? found[0]![0] : null;
}

/** Mã của bảng → đội. Mã lạ, hoặc mã cũ của đội chưa đá trận nào mùa này, thì nhận đội có đúng thành tích đó, miễn là đội ấy chưa có dòng trong bảng. */
export function rowTeams(table: SportTable, known: ReadonlyMap<string, number>, games: readonly DbGame[]): Map<string, number> {
  const out = new Map(known), playing = new Set(games.flatMap((g) => [g.home_team_id, g.away_team_id])), rows = table.flatMap((g) => g.rows), taken = new Set(rows.map((r) => known.get(r.key)));
  for (const r of rows) if (!playing.has(known.get(r.key) ?? -1)) { const t = sameRecord(r, games); if (t !== null && !taken.has(t)) out.set(r.key, t); }
  return out;
}

/** Bảng công khai: chấm mọi dự đoán đã khoá của mùa. */
export function record(rows: readonly Scored[]): { n: number; hit: number; brier: number } | null {
  if (rows.length === 0) return null;
  let hit = 0, brier = 0;
  for (const r of rows) {
    const p = [r.home, r.draw, r.away], o = r.home_score > r.away_score ? 0 : r.home_score === r.away_score ? 1 : 2;
    if (p.indexOf(Math.max(...p)) === o) hit++;
    brier += p.reduce((s, x, i) => s + (x - (i === o ? 1 : 0)) ** 2, 0);
  }
  return { n: rows.length, hit, brier: Math.round((brier / rows.length) * 1e4) / 1e4 };
}

/** Sức mạnh sau mọi trận đã xong, và xác suất cho trận sắp tới. Chạy lại với cùng dữ liệu ra cùng kết quả. */
export function radar(games: readonly DbGame[], model: MarginLeague, now: number): { ratings: Map<number, MarginRating>; next: Prediction[] } {
  const ratings = new Map<number, MarginRating>(), p = model.params;
  const done = games.filter((g) => g.status === "finished" && g.home_score !== null && g.away_score !== null && (model.draws || g.home_score !== g.away_score)).sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id - b.id);
  let season: number | null = null;
  for (const g of done) {
    if (season !== null && g.season > season) newSeason(ratings, p);
    season = Math.max(season ?? g.season, g.season);
    applyMargin(ratings, { home_team_id: g.home_team_id, away_team_id: g.away_team_id, home_score: g.home_score!, away_score: g.away_score!, kickoff_at: g.starts_at }, p);
  }
  const known = new Set(done.flatMap((g) => [g.home_team_id, g.away_team_id])), first = Math.min(...done.map((g) => g.season));
  const played = (id: number) => (ratings.get(id)?.played ?? 0) >= 5 || (known.has(id) && done.some((g) => g.season > first - 1 && g.season < (season ?? 0) && (g.home_team_id === id || g.away_team_id === id)));
  const next = games.filter((g) => g.status === "scheduled" && Date.parse(g.starts_at) > now + 5 * 60_000 && Date.parse(g.starts_at) < now + LOCK_BEFORE && played(g.home_team_id) && played(g.away_team_id)).map((g): Prediction => {
    const q = predictMargin(ratings, { home_team_id: g.home_team_id, away_team_id: g.away_team_id, kickoff_at: g.starts_at }, p, model.draws);
    const home = Math.round(q.home * 1e5) / 1e5, draw = Math.round(q.draw * 1e5) / 1e5;
    return { game_id: g.id, version: model.version, home, draw, away: Math.round((1 - home - draw) * 1e5) / 1e5, margin: Math.round(q.margin * 100) / 100 };
  });
  return { ratings, next };
}

export async function ingestSports({ store, api, models, now = Date.now, log = console.log }: { store: SportsStore; api: SportsApi; models: Readonly<Record<string, MarginLeague>>; now?: () => number; log?: (line: string) => void }): Promise<{ failures: string[]; saved: number }> {
  const t0 = now(), iso = (t: number) => new Date(t).toISOString(), leagues = await store.leagues(), failures: string[] = [];
  const due = new Map<number, Set<string>>();
  for (const d of await store.due(iso(t0 - CHASE), iso(t0 + 10 * 60_000))) due.set(d.league_id, (due.get(d.league_id) ?? new Set()).add(d.starts_at.slice(0, 10)));
  // Radar AI đổi bản: cách lọc trận có thể đã đổi, nên nạp lại cả mùa này lẫn các mùa cũ, dọn trận không còn dùng rồi mới tính lại.
  const renewed = new Set(leagues.filter((l) => l.radar_version != null && models[l.slug] && models[l.slug]!.version !== l.radar_version).map((l) => l.id));
  for (const l of leagues) if (renewed.has(l.id)) { l.history = []; l.refreshed_at = null; }
  const stale = (l: League) => !l.refreshed_at || t0 - Date.parse(l.refreshed_at) > FULL_EVERY;
  // Trận đang đá trước, rồi giải lâu chưa nạp; mùa cũ để khởi động Radar AI làm sau cùng.
  const jobs = [
    ...leagues.filter((l) => due.has(l.id) && !stale(l)).map((l) => ({ l, kind: "day" as const })),
    ...leagues.filter(stale).sort((a, b) => (a.refreshed_at ?? "").localeCompare(b.refreshed_at ?? "")).map((l) => ({ l, kind: "full" as const })),
    ...leagues.filter((l) => models[l.slug] && l.history.length < HISTORY).map((l) => ({ l, kind: "past" as const })),
  ];
  const touched = new Set<number>();
  let saved = 0, broke = 0;
  for (const { l, kind } of jobs) {
    try {
      const fetchSeason = async (y: number) => { const all = await api.games(l.api, l.api_query, y), g = l.slug === "nba" ? withoutPreseason(all) : all; return MIXED.has(l.slug) && y === l.season ? currentPart(g, t0) : g; };
      if (kind === "past") {
        for (const y of [l.season - 1, l.season - 2, l.season - 3].filter((y) => !l.history.includes(y))) {
          const games = (await fetchSeason(y)).filter((g) => g.status === "finished").map((g) => ({ ...g, periods: [], note: null })); // mùa cũ chỉ cần kết quả
          if (games.length) { await store.save(l, y, games); if (renewed.has(l.id)) await store.retire(l.id, y, new Set(games.map((g) => g.key))); }
          l.history.push(y); await store.update(l.id, { history: l.history }); saved += games.length; touched.add(l.id);
        }
        continue;
      }
      let games: SportGame[] = [];
      if (kind === "day") for (const date of due.get(l.id)!) games.push(...(await api.games(l.api, l.api_query, l.season, date)));
      else {
        games = await fetchSeason(l.season);
        // Hết trận sắp tới: xem mùa sau đã có lịch gần chưa.
        if (!games.some((g) => Date.parse(g.at) > t0)) {
          const later = await api.games(l.api, l.api_query, l.season + 1), soon = later.map((g) => Date.parse(g.at)).sort((a, b) => a - b)[0];
          if (soon !== undefined && soon < t0 + 30 * DAY) { if (games.length) await store.save(l, l.season, games); l.season++; games = later; await store.update(l.id, { season: l.season }); }
        }
      }
      const ids = games.length ? await store.save(l, l.season, games) : new Map<string, number>();
      saved += games.length; touched.add(l.id);
      if (kind === "full" || games.some((g) => g.status === "finished")) {
        let table: SportTable | null = await api.table(l.api, l.api_query, l.season), own = false;
        // Chỉ bốn giải Mỹ (nguồn không có bảng dùng được). Cúp loại trực tiếp mà xếp theo tỉ lệ thắng thì vô nghĩa.
        if (!table && kind === "full" && l.api_query.startsWith("league=")) { table = tableFrom(games); own = true; }
        if (table) {
          const missing = table.flatMap((g) => g.rows.map((r) => r.key)).filter((k) => !ids.has(k));
          const team = missing.length ? rowTeams(table, new Map([...await store.teamIds(l.api, missing), ...ids]), await store.games(l.id, [l.season])) : ids;
          const standings = table.map((g) => ({ name: g.name, own, rows: g.rows.flatMap(({ key, ...r }) => { const t = team.get(key); return t ? [{ t, ...r }] : []; }) })).filter((g) => g.rows.length > 0);
          if (standings.length) await store.update(l.id, { standings });
        } else if (own) await store.update(l.id, { standings: [] });
      }
      if (kind === "full" && games.length) await store.retire(l.id, l.season, new Set(games.map((g) => g.key)));
      if (kind === "full") { l.refreshed_at = iso(t0); await store.update(l.id, { refreshed_at: l.refreshed_at }); }
    } catch (e) {
      if (e instanceof SportsBudget) { log(`Dừng nạp: ${e.message}. Phần còn lại để lượt sau.`); break; }
      failures.push(`${l.slug}: ${e instanceof Error ? e.message : String(e)}`);
      if (++broke >= 6) { log("Nhiều giải hỏng liên tiếp: dừng để không phí lượt gọi."); break; }
    }
  }
  // Radar AI chỉ chạy khi giải đã đủ mùa cũ: thiếu lịch sử thì sức mạnh khởi động sai.
  let locked = 0;
  for (const l of leagues) {
    const model = models[l.slug]; if (!model || l.history.length < HISTORY) continue;
    try {
      const games = await store.games(l.id, [l.season, ...l.history]), { ratings, next } = radar(games, model, now());
      const old = await store.predicted(next.map((p) => p.game_id)), fresh = next.filter((p) => !old.has(p.game_id));
      if (fresh.length) await store.lock(fresh); locked += fresh.length;
      if (!touched.has(l.id)) continue;
      const now_in = new Set(games.filter((g) => g.season === l.season).flatMap((g) => [g.home_team_id, g.away_team_id]));
      await store.power(l.id, [...ratings.values()].filter((r) => now_in.has(r.team_id) && r.played > 0).map((r) => ({ team_id: r.team_id, value: Math.round(r.value * 100) / 100, sd: Math.max(0.01, Math.round(r.sd * 100) / 100) })));
      await store.update(l.id, { radar: { version: model.version, test: model.test, record: record(await store.scored(l.id, l.season)) } });
    } catch (e) { failures.push(`${l.slug} (Radar AI): ${e instanceof Error ? e.message : String(e)}`); }
  }
  log(`Đa môn: ${touched.size} giải, ${saved} trận, khoá ${locked} dự đoán, ${api.calls()} lượt gọi.`);
  return { failures, saved };
}
