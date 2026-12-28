import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import type { Locale } from "./i18n";
import { remember } from "./remember";
import { formOf, sportInfo, sportPath, SPORTS, winner, type Game, type GameNote, type LeagueTag, type SportKey, type Standing } from "./sports";

export type LeagueRow = { id: number; sport: SportKey; slug: string; name_vi: string; name_en: string; region: string; rank: number; season: number; refreshed_at: string | null; radar: Radar | null };
export type Radar = { version: number; test: { games: number; hit: number; base_hit: number }; record: { n: number; hit: number; brier: number } | null };
export type Power = { t: number; v: number; sd: number };
type GameRow = { id: number; league_id: number; home_team_id: number; away_team_id: number; starts_at: string; status: Game["st"]; round: string | null; home_score: number | null; away_score: number | null; periods: [number, number][]; note: GameNote | null; home: { name: string; short_name: string | null }; away: { name: string; short_name: string | null }; q: { home: number; draw: number; away: number } | null };

const GAME = "id,league_id,home_team_id,away_team_id,starts_at,status,round,home_score,away_score,periods,note,home:sport_teams!sport_games_home_team_id_fkey(name,short_name),away:sport_teams!sport_games_away_team_id_fkey(name,short_name),q:sport_predictions(home,draw,away)";
/** Bảng chưa có (migration chưa chạy): coi như chưa có mục này, không làm hỏng trang. */
const absent = (e: { code?: string; message: string }) => e.code === "PGRST205" || e.code === "42P01";

const load = remember(60_000, async (): Promise<LeagueRow[]> => {
  if (!db) return [];
  const source = await db.from("data_sources").select("key").eq("key", "highlightly").eq("may_display", true).maybeSingle();
  if (source.error || !source.data) return [];
  const { data, error } = await db.from("sport_leagues").select("id,sport,slug,name_vi,name_en,region,rank,season,refreshed_at,radar").not("refreshed_at", "is", null).order("rank").limit(500).overrideTypes<LeagueRow[], { merge: false }>();
  if (error) return absent(error) ? [] : fail("giải đa môn", error.message);
  const order = SPORTS.map((x) => x.key as string);
  return data.filter((l) => sportInfo(l.sport)).sort((a, b) => order.indexOf(a.sport) - order.indexOf(b.sport) || a.rank - b.rank);
});
/** Mọi giải đã nạp ít nhất một lần. */
export const getSportLeagues = cache(() => load());

export const tagOf = (locale: Locale, l: LeagueRow): LeagueTag => ({ slug: l.slug, sport: l.sport, name: locale === "vi" ? l.name_vi : l.name_en, href: sportPath(locale, l.sport, l.slug), region: l.region });

const pack = (g: GameRow, slug: string): Game => ({
  id: g.id, l: slug, at: g.starts_at, st: g.status, h: [g.home.name, g.home.short_name], a: [g.away.name, g.away.short_name], s: g.home_score === null || g.away_score === null ? null : [g.home_score, g.away_score], p: g.periods, n: g.note, r: g.round,
  q: g.q ? [Number(g.q.home), Number(g.q.draw), Number(g.q.away)] : null,
});

/** Trận quanh lúc này của các giải: mặc định từ hôm qua tới ngày kia. Giải thứ hạng cao đứng trước khi phải cắt bớt. */
export async function getGamesAround(leagues: readonly LeagueRow[], now: number, back = 30, ahead = 48, max = 400): Promise<Game[]> {
  if (!db || leagues.length === 0) return [];
  const slug = new Map(leagues.map((l) => [l.id, l.slug])), iso = (h: number) => new Date(now + h * 3_600_000).toISOString();
  const { data, error } = await db.from("sport_games").select(GAME).in("league_id", [...slug.keys()]).gte("starts_at", iso(-back)).lte("starts_at", iso(ahead)).neq("status", "cancelled").order("starts_at").order("id").limit(max).overrideTypes<GameRow[], { merge: false }>();
  if (error) return absent(error) ? [] : fail("trận đa môn", error.message);
  return data.map((g) => pack(g, slug.get(g.league_id)!));
}

export type LeagueData = { league: LeagueRow; games: Game[]; teams: Map<number, [string, string | null]>; standings: Standing[]; form: Map<number, (1 | 0 | -1)[]>; power: Power[]; total: { done: number; left: number }; sides: Map<number, [number, number]> };
export const getSportLeague = cache(async (slug: string): Promise<LeagueData | null> => {
  const league = (await getSportLeagues()).find((l) => l.slug === slug);
  if (!db || !league) return null;
  const now = new Date().toISOString(), base = () => db!.from("sport_games").select(GAME).eq("league_id", league.id).eq("season", league.season).neq("status", "cancelled");
  const count = (done: boolean) => { const q = db!.from("sport_games").select("id", { count: "exact", head: true }).eq("league_id", league.id).eq("season", league.season); return done ? q.eq("status", "finished") : q.in("status", ["scheduled", "live"]); };
  const [past, next, table, power, done, left, results] = await Promise.all([
    base().lt("starts_at", now).order("starts_at", { ascending: false }).limit(40).overrideTypes<GameRow[], { merge: false }>(),
    base().gte("starts_at", now).order("starts_at").limit(40).overrideTypes<GameRow[], { merge: false }>(),
    db.from("sport_leagues").select("standings").eq("id", league.id).single().overrideTypes<{ standings: Standing[] | null }, { merge: false }>(),
    db.from("sport_power").select("team_id,value,sd").eq("league_id", league.id).limit(400).overrideTypes<{ team_id: number; value: number; sd: number }[], { merge: false }>(),
    count(true), count(false),
    db.from("sport_games").select("home_team_id,away_team_id,starts_at,status,home_score,away_score,note").eq("league_id", league.id).eq("season", league.season).eq("status", "finished").order("starts_at", { ascending: false }).limit(1000)
      .overrideTypes<Pick<GameRow, "home_team_id" | "away_team_id" | "starts_at" | "status" | "home_score" | "away_score" | "note">[], { merge: false }>(),
  ]);
  for (const r of [past, next, table, power, results]) if (r.error) fail(`giải ${slug}`, r.error.message);
  const rows = [...past.data!, ...next.data!].sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id - b.id), standings = table.data!.standings ?? [];
  const teams = new Map<number, [string, string | null]>(rows.flatMap((g) => [[g.home_team_id, [g.home.name, g.home.short_name]], [g.away_team_id, [g.away.name, g.away.short_name]]] as [number, [string, string | null]][]));
  const missing = [...new Set([...standings.flatMap((s) => s.rows.map((r) => r.t)), ...power.data!.map((p) => p.team_id)])].filter((id) => !teams.has(id));
  if (missing.length) {
    const { data, error } = await db.from("sport_teams").select("id,name,short_name").in("id", missing.slice(0, 500));
    if (error) fail("đội đa môn", error.message);
    for (const t of data!) teams.set(Number(t.id), [t.name, t.short_name]);
  }
  const mean = power.data!.reduce((s, p) => s + Number(p.value), 0) / Math.max(1, power.data!.length);
  return {
    league, teams, standings, games: rows.map((g) => pack(g, slug)), total: { done: done.count ?? 0, left: left.count ?? 0 }, sides: new Map(rows.map((g) => [g.id, [g.home_team_id, g.away_team_id]])),
    form: formOf(results.data!.map((g) => ({ home: g.home_team_id, away: g.away_team_id, at: g.starts_at, result: winner({ st: g.status, s: g.home_score === null || g.away_score === null ? null : [g.home_score, g.away_score], n: g.note }) }))),
    power: power.data!.filter((p) => teams.has(p.team_id)).map((p) => ({ t: p.team_id, v: Number(p.value) - mean, sd: Number(p.sd) })).sort((a, b) => b.v - a.v || a.t - b.t),
  };
});
