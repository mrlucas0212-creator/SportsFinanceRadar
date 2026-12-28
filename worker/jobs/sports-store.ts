import { createClient } from "@supabase/supabase-js";
import type { DbGame, League, Prediction, Scored, SportsStore } from "./ingest-sports.ts";

/** Dùng khoá service_role nên chỉ chạy ở worker, không bao giờ ở web. */
export function createSportsStore(url: string, serviceKey: string): SportsStore & { ready(): Promise<boolean> } {
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const check = (what: string, error: { message: string } | null) => { if (error) throw new Error(`Supabase: ${what}: ${error.message}`); };
  const chunks = <T,>(x: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(x.length / n) }, (_, i) => x.slice(i * n, i * n + n));
  /** Supabase trả tối đa 1.000 dòng mỗi lượt. */
  async function all<T>(what: string, page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) { const { data, error } = await page(from, from + 999); check(what, error); out.push(...(data as T[])); if ((data as T[]).length < 1000) return out; }
  }
  const teamIds: SportsStore["teamIds"] = async (api, keys) => {
    const out = new Map<string, number>();
    for (const part of chunks(keys, 150)) { const { data, error } = await db.from("sport_teams").select("id,provider_key").eq("api", api).in("provider_key", part); check("đọc đội", error); for (const t of data!) out.set(String(t.provider_key), Number(t.id)); }
    return out;
  };
  return {
    async ready() { const { error } = await db.from("sport_leagues").select("id").limit(1); if (error && /schema cache|does not exist/.test(error.message)) return false; check("đọc giải", error); return true; },
    async leagues() { const { data, error } = await db.from("sport_leagues").select("id,slug,sport,api,api_query,season,history,refreshed_at,radar_version:radar->version").order("rank").order("id"); check("đọc giải", error); return data as unknown as League[]; },
    due: (from, to) => all("trận đang chờ", (a, b) => db.from("sport_games").select("league_id,starts_at").in("status", ["scheduled", "live"]).gte("starts_at", from).lte("starts_at", to).order("id").range(a, b)),
    teamIds,
    async save(league, season, games) {
      const teams = new Map(games.flatMap((g) => [g.home, g.away]).map((t) => [t.key, { sport: league.sport, api: league.api, provider_key: t.key, name: t.name, short_name: t.short }]));
      for (const part of chunks([...teams.values()], 500)) check("ghi đội", (await db.from("sport_teams").upsert(part, { onConflict: "api,provider_key" })).error);
      const ids = await teamIds(league.api, [...teams.keys()]);
      const rows = games.map((g) => ({ league_id: league.id, season, provider_key: g.key, home_team_id: ids.get(g.home.key), away_team_id: ids.get(g.away.key), starts_at: g.at, status: g.status, round: g.round, home_score: g.hs, away_score: g.as, periods: g.periods, note: g.note, updated_at: new Date().toISOString() }));
      for (const part of chunks(rows, 500)) check("ghi trận", (await db.from("sport_games").upsert(part, { onConflict: "league_id,provider_key" })).error);
      return ids;
    },
    async retire(league, season, keep) {
      const rows = await all<{ id: number; provider_key: string; p: unknown }>("trận đã lưu", (a, b) => db.from("sport_games").select("id,provider_key,p:sport_predictions(game_id)").eq("league_id", league).eq("season", season).neq("status", "cancelled").order("id").range(a, b));
      const gone = rows.filter((r) => !keep.has(r.provider_key) && (Array.isArray(r.p) ? r.p.length === 0 : !r.p)).map((r) => r.id);
      // Nguồn trả thiếu nhiều thì coi là lỗi của nguồn, không đổi gì.
      if (gone.length > rows.length * 0.3) return 0;
      for (const part of chunks(gone, 200)) check("ghi trận huỷ", (await db.from("sport_games").update({ status: "cancelled", home_score: null, away_score: null }).in("id", part)).error);
      return gone.length;
    },
    games: (league, seasons) => all<DbGame>("đọc trận", (a, b) => db.from("sport_games").select("id,season,provider_key,home_team_id,away_team_id,starts_at,status,home_score,away_score").eq("league_id", league).in("season", seasons).order("id").range(a, b)),
    async update(league, change) { check("ghi giải", (await db.from("sport_leagues").update(change).eq("id", league)).error); },
    async predicted(ids) { const out = new Set<number>(); for (const part of chunks(ids, 200)) { const { data, error } = await db.from("sport_predictions").select("game_id").in("game_id", part); check("đọc dự đoán", error); for (const p of data!) out.add(Number(p.game_id)); } return out; },
    async lock(rows: Prediction[]) { check("khoá dự đoán", (await db.from("sport_predictions").insert(rows)).error); },
    async scored(league, season) {
      const rows = await all<Omit<Scored, "home_score" | "away_score"> & { game: { home_score: number; away_score: number } }>("chấm dự đoán", (a, b) => db.from("sport_predictions").select("game_id,version,home,draw,away,margin,game:sport_games!inner(home_score,away_score)").eq("game.league_id", league).eq("game.season", season).eq("game.status", "finished").order("game_id").range(a, b));
      return rows.map(({ game, ...p }) => ({ ...p, home: Number(p.home), draw: Number(p.draw), away: Number(p.away), ...game }));
    },
    async power(league, rows) {
      if (rows.length === 0) return;
      check("ghi sức mạnh", (await db.from("sport_power").upsert(rows.map((r) => ({ ...r, league_id: league, updated_at: new Date().toISOString() })), { onConflict: "league_id,team_id" })).error);
      const { data, error } = await db.from("sport_power").select("team_id").eq("league_id", league); check("đọc sức mạnh", error);
      const keep = new Set(rows.map((r) => r.team_id)), gone = data!.map((r) => Number(r.team_id)).filter((id) => !keep.has(id)); // đội rời giải
      if (gone.length) check("dọn sức mạnh", (await db.from("sport_power").delete().eq("league_id", league).in("team_id", gone)).error);
    },
  };
}
