import { parseDetail, type MatchDetail } from "./match-detail.ts";
import type { Moment } from "./timeline.ts";
import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import type { ModelReasons } from "@/packages/engine/match/predict";
import type { MysticReasons } from "@/packages/mystic/sports/match-reading";
import { newestVersionOnly, type Match, type Team } from "./football-view";
import { conferenceByLeagueCup, parseEuropePlaces, type EuropePlace } from "./europe-places";
import { parseLeaguePhase, type LeaguePhase } from "./cup-view";
import { TIEBREAKERS, type Tiebreaker } from "../packages/engine/rules/league";
import type { SharedIndex } from "./index-view";
import type { Locale } from "./i18n";
import { DEFAULT_LEAGUE, LEAGUES, type LeagueKey } from "./leagues";
import { remember } from "./remember";
import type { Duel, Expectation, LockedBin, ScoreGroup, Total } from "./scoreboard-view";
import { inForce, lockInForce } from "./lock-in-force";
import { outcomeOf, type Outcome, type Shares } from "./match-view";
import { modelPick, packAnswer, type Answers } from "./picks";
import { favourites, type Favourite } from "./scoreboard-view";
import type { Stake } from "./stakes-view";
import type { RankPoints, RatingPoint, Slot, TeamRanks } from "./summary-view";
import { parseDate } from "@/packages/mystic/sports/athletes";
import { ageOn, vietnamToday } from "@/packages/mystic/sports/day-reading";

const SOURCE = "football-data-org";
export type Position = "goalkeeper" | "defender" | "midfielder" | "forward";
/** `born` rỗng với người chưa đủ 18 tuổi; khi đó `minor_age` là số tuổi. Cả hai rỗng khi nguồn không có ngày sinh. */
import type { PastResult } from "./match-view";
import type { SeasonGoals, PastSeason, ScorerRow } from "./scorers-view";
export type SquadPlayer = { slug: string; name: string; born: string | null; minor_age: number | null; position: Position | null };
/** `tiebreakers`: thứ tự khi bằng điểm theo điều lệ đã khai báo; null khi mùa chưa có điều lệ. */
export type League = { key: LeagueKey; season_id: number; season: string; teams: Team[]; matches: Match[]; attribution: string; tiebreakers: Tiebreaker[] | null; /** Các nhóm hạng theo điều lệ (vô địch, top 4, xuống hạng); rỗng khi mùa chưa có điều lệ. */ zones: { key: string; from: number; to: number }[]; /** Suất Europa League, Conference League theo bảng phân suất của UEFA; rỗng khi chưa khai báo. */ europe: EuropePlace[]; conference_by_league_cup: boolean };
export type PlayerRow = SquadPlayer & { /** Các mùa có tên trong danh sách ghi bàn của nguồn. */ seasons: SeasonGoals[]; born_source: string | null; team: Team | null; attribution: string };

type TeamCols = { id: number; slug_en: string; name_en: string; short_name: string | null; code?: string | null; crest_url?: string | null; founded_on: string | null; venue: { name: string; capacity: number | null } | null };

/** Đọc một giải theo `competitions.slug_en`. `rules` trả nguyên để nơi gọi đọc phần riêng của mình. */
const loadCompetition = cache(async (key: string): Promise<(Omit<League, "key"> & { rules: unknown }) | null> => {
  if (!db) return null;
  const [source, season] = await Promise.all([
    db.from("data_sources").select("attribution").eq("key", SOURCE).eq("may_display", true).maybeSingle(),
    db.from("seasons").select("id,label,rules,competitions!inner(slug_en)").eq("competitions.slug_en", key).lte("start_date", new Date().toISOString().slice(0, 10)).order("start_date", { ascending: false }).limit(1).maybeSingle(), // mùa đã bắt đầu gần nhất: khai báo trước mùa sau không làm trống trang
  ]);
  if (source.error) fail("nguồn dữ liệu", source.error.message);
  if (season.error) fail("mùa giải", season.error.message);
  if (!source.data || !season.data) return null;
  const cols = "id,round,kickoff_at,status,home_team_id,away_team_id,home_score,away_score,slug_vi,slug_en";
  const client = db;
  const seasonId = season.data.id;
  const read = (c: string) => client.from("matches").select(c).eq("season_id", seasonId).order("kickoff_at").limit(1000).overrideTypes<Match[], { merge: false }>();
  let { data: rows, error } = await read(`${cols},kickoff_confirmed`);
  // Trước migration 0017 chưa có cột này: đọc như cũ, mọi trận coi như đã chốt giờ.
  if (error?.code === "42703") ({ data: rows, error } = await read(cols));
  if (error || !rows) fail("lịch đấu", error?.message ?? "không có dữ liệu");
  const matches = rows.map((m) => ({ ...m, kickoff_confirmed: m.kickoff_confirmed ?? true }));
  const ids = [...new Set(matches.flatMap((m) => [m.home_team_id, m.away_team_id]))];
  if (ids.length === 0) return null;
  const teamCols = "id,slug_en,name_en,short_name,founded_on,venue:venues(name,capacity)";
  const readTeams = (c: string) => client.from("teams").select(c).in("id", ids).order("name_en").overrideTypes<TeamCols[], { merge: false }>();
  let teams = await readTeams(`${teamCols},code,crest_url`);
  // Trước migration 0034 chưa có cột huy hiệu; trước 0024 chưa có cột mã đội.
  if (teams.error?.code === "42703") teams = await readTeams(`${teamCols},code`);
  if (teams.error?.code === "42703") teams = await readTeams(teamCols);
  if (teams.error) fail("đội bóng", teams.error.message);
  const order = (season.data.rules as { tiebreakers?: unknown } | null)?.tiebreakers;
  const slots = (season.data.rules as { slots?: unknown } | null)?.slots;
  const zones = (Array.isArray(slots) ? slots : []).flatMap((s: { label_key?: unknown; from_rank?: unknown; to_rank?: unknown }) =>
    typeof s?.label_key === "string" && Number.isInteger(s.from_rank) && Number.isInteger(s.to_rank) ? [{ key: s.label_key, from: Number(s.from_rank), to: Number(s.to_rank) }] : []);
  const deductions = (season.data.rules as { deductions?: unknown } | null)?.deductions;
  const deducted = new Map<number, number>();
  for (const d of (Array.isArray(deductions) ? deductions : []) as { team_id?: unknown; points?: unknown }[]) deducted.set(Number(d.team_id), (deducted.get(Number(d.team_id)) ?? 0) + Number(d.points));
  return {
    rules: season.data.rules,
    tiebreakers: Array.isArray(order) ? order.filter((v): v is Tiebreaker => TIEBREAKERS.some((known) => known === v)) : null,
    zones,
    europe: parseEuropePlaces(season.data.rules),
    conference_by_league_cup: conferenceByLeagueCup(season.data.rules),
    season_id: Number(season.data.id),
    season: String(season.data.label),
    teams: teams.data.map((t) => ({ id: Number(t.id), slug: String(t.slug_en), name: String(t.name_en), short_name: String(t.short_name ?? t.name_en), code: t.code ?? null, crest: t.crest_url ?? null, founded: t.founded_on ? Number(String(t.founded_on).slice(0, 4)) : null, venue: t.venue ? { name: String(t.venue.name), capacity: t.venue.capacity } : null, ...(deducted.get(Number(t.id)) && { deducted: deducted.get(Number(t.id)) }) })),
    matches,
    attribution: String(source.data.attribution),
  };
});

/** Mọi giải đã khai báo và có trận, theo thứ tự trong `LEAGUES`. */
function withoutRules<T extends { rules: unknown }>(loaded: T): Omit<T, "rules"> {
  const copy: Partial<T> = { ...loaded };
  delete copy.rules;
  return copy as Omit<T, "rules">;
}

/** null = chưa nối cơ sở dữ liệu, chưa khai báo giải, hoặc nguồn chưa được duyệt hiển thị. Không có dữ liệu mẫu: không bịa tỉ số. */
export const getLeague = cache(async (key: LeagueKey = DEFAULT_LEAGUE): Promise<League | null> => {
  const loaded = await loadCompetition(key);
  if (!loaded) return null;
  return { ...withoutRules(loaded), key };
});

export type CupLeague = Omit<League, "key"> & { phase: LeaguePhase };
/** Champions League: chỉ có khi điều lệ vòng phân hạng đã khai báo (migration 0031); chưa có thì trang giải trả 404. */
export const getChampionsLeague = cache(async (): Promise<CupLeague | null> => {
  const loaded = await loadCompetition("champions-league");
  const phase = loaded && parseLeaguePhase(loaded.rules);
  if (!loaded || !phase) return null;
  return { ...withoutRules(loaded), phase };
});

/**
 * Những gì thanh điều hướng cần biết: giải nào đã có mùa đang chạy, đã có trang Radar Index chưa.
 * Bốn truy vấn nhỏ thay cho việc tải toàn bộ lịch đấu mọi giải: khung trang chạy ở mọi lượt xem của trang dựng theo yêu cầu
 * (bài viết, tác giả, vận động viên), nên phải nhẹ. Điều kiện khớp với `loadCompetition` và trang Radar Index.
 */
export const getNavFacts = cache(async (): Promise<{ leagues: Set<string>; index: boolean }> => {
  const none = { leagues: new Set<string>(), index: false };
  if (!db) return none;
  const [source, seasons, rating, model] = await Promise.all([
    db.from("data_sources").select("key").eq("key", SOURCE).eq("may_display", true).maybeSingle(),
    db.from("seasons").select("competitions!inner(slug_en)").lte("start_date", new Date().toISOString().slice(0, 10)).limit(1000).overrideTypes<{ competitions: { slug_en: string } }[], { merge: false }>(),
    db.from("shared_ratings").select("as_of").limit(1),
    getMatchModel(),
  ]);
  if (source.error) fail("nguồn dữ liệu", source.error.message);
  if (seasons.error) fail("mùa giải", seasons.error.message);
  if (!source.data) return none;
  // Bảng chỉ số chưa có (migration chưa chạy) thì coi như chưa có trang, không làm hỏng khung trang.
  return { leagues: new Set(seasons.data.map((s) => s.competitions.slug_en)), index: !rating.error && (rating.data?.length ?? 0) > 0 && Boolean(model?.backtest?.cup) };
});

export const getLeagues = cache(async (): Promise<League[]> => (await Promise.all(LEAGUES.map((l) => getLeague(l.key)))).filter((l) => l !== null));

/** Mùa kèm giải, nhúng trong một dòng của `matches`. */
type InSeason = { season: { competitions: { slug_en: string } } };
const SEASON = "season:seasons!inner(competitions!inner(slug_en))";
/** Giải đang hiện trên trang trong số các giải tìm được, theo thứ tự của `LEAGUES`. */
const shownKeys = (rows: InSeason[]) => LEAGUES.map((l) => l.key).filter((k) => rows.some((r) => r.season.competitions.slug_en === k));

/**
 * Giải của một trận, tìm theo đường dẫn. Trang trận phần lớn dựng theo lượt xem, nên hỏi trận thuộc giải nào rồi chỉ tải giải đó:
 * tải cả chín giải tốn 36 lượt hỏi, mà gói miễn phí của Workers chỉ cho 50 lượt mỗi yêu cầu. null = không có trận này trong mùa đang hiện.
 */
export const getLeagueOfMatch = cache(async (locale: Locale, slug: string): Promise<League | null> => {
  const key = shownKeys(await seasonOfMatch(locale, slug))[0];
  const league = key ? await getLeague(key) : null;
  return league?.matches.some((m) => slugIn(locale, m) === slug) ? league : null;
});

const slugIn = (locale: Locale, m: Match) => (locale === "vi" ? m.slug_vi : m.slug_en);
const seasonOfMatch = cache(async (locale: Locale, slug: string): Promise<InSeason[]> => {
  if (!db) return [];
  const { data, error } = await db.from("matches").select(SEASON).eq(locale === "vi" ? "slug_vi" : "slug_en", slug).limit(1).overrideTypes<InSeason[], { merge: false }>();
  if (error) fail("trận đấu", error.message);
  return data;
});

/** Champions League, nếu đường dẫn là một trận của mùa cúp đang hiện. */
export const getCupOfMatch = cache(async (locale: Locale, slug: string): Promise<CupLeague | null> => {
  if (!(await seasonOfMatch(locale, slug)).some((r) => r.season.competitions.slug_en === "champions-league")) return null;
  const cup = await getChampionsLeague();
  return cup?.matches.some((m) => slugIn(locale, m) === slug) ? cup : null;
});

/** Champions League, nếu đội có trận ở mùa cúp đang hiện. Hỏi một dòng trước, nên đội không dự cúp chỉ tốn một lượt hỏi. */
export const getCupOfTeam = cache(async (teamId: number): Promise<CupLeague | null> => {
  if (!db) return null;
  const { data, error } = await db.from("matches").select(SEASON).eq("season.competitions.slug_en", "champions-league").or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`).limit(1)
    .overrideTypes<InSeason[], { merge: false }>();
  if (error) fail("trận cúp của đội", error.message);
  const cup = data.length > 0 ? await getChampionsLeague() : null;
  return cup?.teams.some((t) => t.id === teamId) ? cup : null;
});

/** Giải quốc nội đang hiện của từng đội dự cúp, tối đa hai giải nên không tốn nhiều lượt hỏi. Đội ngoài các giải của trang thì vắng mặt. */
export const getHomeLeagues = cache(async (a: number, b: number): Promise<Map<number, League>> => {
  const out = new Map<number, League>();
  if (!db) return out;
  const { data, error } = await db.from("matches").select(`home_team_id,${SEASON}`).in("home_team_id", [a, b]).order("kickoff_at", { ascending: false }).limit(200)
    .overrideTypes<(InSeason & { home_team_id: number })[], { merge: false }>();
  if (error) fail("giải của đội", error.message);
  for (const id of [a, b]) {
    for (const key of shownKeys(data.filter((r) => r.home_team_id === id))) {
      const league = await getLeague(key);
      if (league?.teams.some((t) => t.id === id)) { out.set(id, league); break; }
    }
  }
  return out;
});

/** Đường dẫn của một đội theo mã; một lượt hỏi, không tải giải nào. */
export async function getTeamSlug(id: number): Promise<string | null> {
  if (!db) return null;
  const { data, error } = await db.from("teams").select("slug_en").eq("id", id).maybeSingle();
  if (error) fail("đội bóng", error.message);
  return data ? String(data.slug_en) : null;
}

/** Giải của một đội trong mùa đang hiện, cùng cách với `getLeagueOfMatch`. Đội vừa đổi hạng có trận ở hai giải: lấy giải có đội này ở mùa đang hiện. */
export const getLeagueOfTeam = cache(async (slug: string): Promise<League | null> => {
  if (!db) return null;
  const team = await db.from("teams").select("id").eq("slug_en", slug).limit(1);
  if (team.error) fail("đội bóng", team.error.message);
  const id = team.data[0]?.id;
  if (id === undefined) return null;
  const { data, error } = await db.from("matches").select(SEASON).eq("home_team_id", id).order("kickoff_at", { ascending: false }).limit(200).overrideTypes<InSeason[], { merge: false }>();
  if (error) fail("giải của đội", error.message);
  for (const key of shownKeys(data)) {
    const league = await getLeague(key);
    if (league?.teams.some((t) => t.slug === slug)) return league;
  }
  return null;
});

type PlayerCols = { id: number; slug: string; full_name: string; birth_date_source: string | null; position: Position | null };
type Birth = { born: string | null; minor_age: number | null };
const NO_BIRTH: Birth = { born: null, minor_age: null };
const toPlayer = (p: PlayerCols, births: Map<number, Birth>): SquadPlayer => ({ slug: p.slug, name: p.full_name, ...(births.get(p.id) ?? NO_BIRTH), position: p.position });

/**
 * Ngày sinh đi qua view `player_births` (migration 0012): người chưa đủ 18 tuổi chỉ có số tuổi, cơ sở dữ liệu không trả ngày sinh.
 * Khi view chưa có (0012 chưa chạy) thì đọc cột cũ và tự lọc, để trang không trống trong lúc chờ.
 */
async function getBirths(client: NonNullable<typeof db>, ids: number[]): Promise<Map<number, Birth>> {
  if (ids.length === 0) return new Map();
  const view = await client.from("player_births").select("player_id,birth_date,minor_age").in("player_id", ids).limit(1000);
  if (!view.error) return new Map(view.data.map((r) => [Number(r.player_id), { born: r.birth_date as string | null, minor_age: r.minor_age as number | null }]));
  if (view.error.code !== "PGRST205" && view.error.code !== "42P01") fail("ngày sinh", view.error.message);
  const old = await client.from("players").select("id,birth_date").in("id", ids).not("birth_date", "is", null).limit(1000);
  if (old.error) fail("ngày sinh", old.error.message);
  const today = vietnamToday();
  return new Map(old.data.map((r) => {
    const age = ageOn(parseDate(String(r.birth_date)), today);
    return [Number(r.id), age < 18 ? { born: null, minor_age: age } : { born: String(r.birth_date), minor_age: null }];
  }));
}

export const getSquad = cache(async (seasonId: number, teamId: number): Promise<SquadPlayer[]> => {
  if (!db) return [];
  const { data, error } = await db
    .from("season_squads")
    .select("player:players!inner(id,slug,full_name,birth_date_source,position)")
    .eq("season_id", seasonId)
    .eq("team_id", teamId)
    .eq("is_current", true)
    .overrideTypes<{ player: PlayerCols }[], { merge: false }>();
  if (error) fail("đội hình", error.message);
  const births = await getBirths(db, data.map((r) => r.player.id));
  return data.map((r) => toPlayer(r.player, births)).sort((a, b) => a.name.localeCompare(b.name));
});

/** Danh sách ghi bàn mới nhất của mùa (migration 0023). Chưa có bảng thì trả danh sách rỗng. */
/** Các lần hai đội gặp nhau ở giải trong những mùa trước (bảng past_results). Chưa có migration 0025 thì rỗng. */
export const getPastMeetings = cache(async (a: number, b: number): Promise<PastResult[]> => {
  if (!db) return [];
  const { data, error } = await db
    .from("past_results")
    .select("season_year,played_on,home_team_id,away_team_id,home_score,away_score")
    .or(`and(home_team_id.eq.${a},away_team_id.eq.${b}),and(home_team_id.eq.${b},away_team_id.eq.${a})`)
    .order("played_on", { ascending: false })
    .limit(40)
    .overrideTypes<PastResult[], { merge: false }>();
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return [];
    fail("kết quả mùa trước", error.message);
  }
  return data.map((r) => ({ season_year: Number(r.season_year), played_on: String(r.played_on), home_team_id: Number(r.home_team_id), away_team_id: Number(r.away_team_id), home_score: Number(r.home_score), away_score: Number(r.away_score) }));
});

/** Tổng số bàn của một mùa đã khép lại (mọi giải đã nạp), theo cầu thủ. Chưa có migration 0026 thì rỗng. */
export const getPastScorers = cache(async (seasonYear: number): Promise<PastSeason[]> => {
  if (!db) return [];
  const { data, error } = await db
    .from("player_past_seasons")
    .select("played,goals,player:players!inner(slug)")
    .eq("season_year", seasonYear)
    .limit(1000)
    .overrideTypes<{ played: number; goals: number; player: { slug: string } }[], { merge: false }>();
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return [];
    fail("số bàn mùa trước", error.message);
  }
  return data.map((r) => ({ slug: r.player.slug, played: Number(r.played), goals: Number(r.goals) }));
});

export const getScorers = cache(async (seasonId: number): Promise<ScorerRow[]> => {
  if (!db) return [];
  const { data, error } = await db
    .from("current_player_season_stats")
    .select("team_id,played,goals,penalties,recorded_at,player:players!inner(slug,full_name)")
    .eq("season_id", seasonId)
    .gt("goals", 0)
    .order("goals", { ascending: false })
    .limit(200)
    .overrideTypes<{ team_id: number; played: number; goals: number; penalties: number | null; recorded_at: string; player: { slug: string; full_name: string } }[], { merge: false }>();
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return [];
    fail("danh sách ghi bàn", error.message);
  }
  return data.map((r) => ({ slug: r.player.slug, name: r.player.full_name, team_id: r.team_id, played: r.played, goals: r.goals, penalties: r.penalties, recorded_at: r.recorded_at }));
});

/** Số bàn của một cầu thủ theo từng mùa: mùa đang đá và các mùa đã nạp. Hai bảng này chỉ có người nằm trong danh sách ghi bàn của nguồn, nên thiếu dòng không có nghĩa là không ghi bàn. */
async function getSeasonGoals(playerId: number): Promise<SeasonGoals[]> {
  if (!db) return [];
  type Cols = { played: number; goals: number; penalties: number | null; team: { slug_en: string; name_en: string; short_name: string | null } | null };
  const team = "team:teams(slug_en,name_en,short_name)";
  const [now, past] = await Promise.all([
    db.from("current_player_season_stats").select(`played,goals,penalties,recorded_at,season:seasons!inner(start_date,competition:competitions!inner(slug_en)),${team}`).eq("player_id", playerId).limit(20)
      .overrideTypes<(Cols & { recorded_at: string; season: { start_date: string; competition: { slug_en: string } } })[], { merge: false }>(),
    db.from("player_past_seasons").select(`played,goals,penalties,season_year,competition:competitions!inner(slug_en),${team}`).eq("player_id", playerId).limit(40)
      .overrideTypes<(Cols & { season_year: number; competition: { slug_en: string } })[], { merge: false }>(),
  ]);
  if (now.error) fail("số bàn mùa này của cầu thủ", now.error.message);
  if (past.error) fail("số bàn các mùa của cầu thủ", past.error.message);
  const base = (r: Cols) => ({ played: Number(r.played), goals: Number(r.goals), penalties: r.penalties, team: r.team && { name: String(r.team.short_name ?? r.team.name_en), slug: String(r.team.slug_en) } });
  return [
    ...now.data.map((r) => ({ ...base(r), start: Number(r.season.start_date.slice(0, 4)), league: r.season.competition.slug_en, recorded_at: r.recorded_at })),
    ...past.data.map((r) => ({ ...base(r), start: Number(r.season_year), league: r.competition.slug_en, recorded_at: null })),
  ];
}

export const getPlayer = cache(async (slug: string): Promise<PlayerRow | null> => {
  if (!db) return null;
  // Không tải lịch đấu các giải: trang cầu thủ dựng theo lượt xem, chỉ cần nguồn, cầu thủ và đội hiện tại (ba truy vấn nhỏ).
  const [source, player] = await Promise.all([
    db.from("data_sources").select("attribution").eq("key", SOURCE).eq("may_display", true).maybeSingle(),
    db.from("players").select("id,slug,full_name,birth_date_source,position").eq("slug", slug).maybeSingle().overrideTypes<PlayerCols, { merge: false }>(),
  ]);
  if (source.error) fail("nguồn dữ liệu", source.error.message);
  if (player.error) fail("cầu thủ", player.error.message);
  if (!source.data || !player.data) return null;
  const data = player.data;
  const [squad, births, seasons] = await Promise.all([
    db.from("season_squads").select("team:teams!inner(id,slug_en,name_en,short_name)").eq("player_id", data.id).eq("is_current", true).order("first_seen_at", { ascending: false }).limit(1)
      .overrideTypes<{ team: { id: number; slug_en: string; name_en: string; short_name: string | null } }[], { merge: false }>(),
    getBirths(db, [data.id]),
    getSeasonGoals(data.id),
  ]);
  if (squad.error) fail("đội của cầu thủ", squad.error.message);
  const t = squad.data[0]?.team;
  const team: Team | null = t ? { id: Number(t.id), slug: String(t.slug_en), name: String(t.name_en), short_name: String(t.short_name ?? t.name_en), founded: null, venue: null } : null;
  return { ...toPlayer(data, births), born_source: data.birth_date_source, seasons, team, attribution: String(source.data.attribution) };
});

/** Mọi cầu thủ đang có trong đội hình mùa này, cho sitemap. PostgREST trả tối đa 1.000 dòng mỗi lượt. */
export async function getPlayerSlugs(): Promise<string[]> {
  const client = db;
  if (!client) return [];
  const lists = await Promise.all((await getLeagues()).map(async (league) => {
    const { data, error } = await client.from("season_squads").select("player:players!inner(slug)").eq("season_id", league.season_id).eq("is_current", true).limit(1000)
      .overrideTypes<{ player: { slug: string } }[], { merge: false }>();
    if (error) fail("danh sách cầu thủ", error.message);
    return data.map((r) => r.player.slug);
  }));
  return [...new Set(lists.flat())];
}

type Locked = { match_id: number; p_home: number; p_draw: number; p_away: number; locked_at: string; content_hash: string };
export type ModelPrediction = Locked & { source: "model"; scoreline: { home: number; away: number; p: number }[]; reasons: ModelReasons };
export type MysticPrediction = Locked & { source: "mystic"; reasons: MysticReasons };
/** `replaced_at`: lúc khoá của bản hết hiệu lực vì trận dời ngày, nếu có. */
export type Predictions = { model: ModelPrediction | null; mystic: MysticPrediction | null; replaced_at: string | null };

/** Dự đoán đã khoá của các trận. RLS chỉ cho thấy mô hình bản chính (và bản đã nghỉ) cùng bài đọc ngày. */
export const getPredictions = cache(async (ids: readonly number[]): Promise<Map<number, Predictions>> => {
  const out = new Map<number, Predictions>();
  if (!db || ids.length === 0) return out;
  const { data, error } = await db
    .from("predictions")
    .select("match_id,source,p_home,p_draw,p_away,scoreline,reasons,locked_at,content_hash,kickoff_at,match:matches!inner(kickoff_at)")
    .in("match_id", ids)
    .in("source", ["model", "mystic"])
    .order("locked_at")
    .overrideTypes<((ModelPrediction | MysticPrediction) & { kickoff_at: string; match: { kickoff_at: string } })[], { merge: false }>();
  if (error) fail("dự đoán", error.message);
  for (const { match, kickoff_at, ...row } of data) {
    const entry = out.get(row.match_id) ?? { model: null, mystic: null, replaced_at: null };
    // Trận đã dời ngày: bản khoá cho ngày cũ không còn là dự đoán của trận này. Chỉ nhớ lại để nói rõ trên trang trận.
    if (!lockInForce(kickoff_at, match.kickoff_at)) {
      if (row.source === "model") entry.replaced_at = row.locked_at;
      out.set(row.match_id, entry);
      continue;
    }
    // Nhiều phiên bản mô hình cùng khoá một trận thì lấy bản khoá sau cùng.
    if (row.source === "model") entry.model = row;
    else entry.mystic = row;
    out.set(row.match_id, entry);
  }
  return out;
});

export const MOMENT = "match_id,status,home_score,away_score,at";
export type MomentRow = { match_id: number; status: Moment["status"]; home_score: number; away_score: number; at: string };
export const toMoment = (m: MomentRow): Moment => ({ status: m.status, score: [m.home_score, m.away_score], at: m.at });
/** Các lần tỉ số đổi của một trận (0067). Trận đá trước ngày có bảng thì khỏi hỏi; chưa có bảng thì coi như chưa có mốc. */
export const getMoments = cache(async (match: { id: number; kickoff_at: string }): Promise<Moment[]> => {
  if (!db || match.kickoff_at < "2026-12-28" || Date.parse(match.kickoff_at) > Date.now()) return [];
  const { data, error } = await db.from("match_moments").select(MOMENT).eq("match_id", match.id).order("id").limit(200).overrideTypes<MomentRow[], { merge: false }>();
  // Đọc hỏng thì ném lỗi để lớp đệm giữ bản cũ; trả rỗng thì trang trận bị lưu lại mà thiếu diễn biến.
  if (error && !missing(error.code)) fail("diễn biến trận", error.message);
  return (data ?? []).map(toMoment);
});

/** Kết quả đang là bản chốt tạm theo nguồn nhanh, nguồn chính chưa xác nhận (0076). Đọc hỏng hay chưa có bảng thì coi như không: đây chỉ là lời ghi chú. */
export const isProvisional = cache(async (match: { id: number; kickoff_at: string; status: string }): Promise<boolean> => {
  if (!db || match.status !== "finished" || Date.parse(match.kickoff_at) < Date.now() - 14 * 86_400_000) return false;
  const { data } = await db.from("fast_results").select("match_id").eq("match_id", match.id).is("official_at", null).limit(1);
  return (data ?? []).length > 0;
});

export const DETAIL = "events,stats,shots,clock,lineups,events_at";
export type DetailRow = { events: unknown; stats: unknown; shots: unknown; clock: number | null; lineups: unknown; events_at: string | null };
export const toDetail = (r: DetailRow): MatchDetail | null => parseDetail({ ...r, at: r.events_at });
/** Sự kiện, thống kê, đội hình của một trận (0069). Nguồn tắt hay chưa có dòng nào thì null. */
export const getMatchDetail = cache(async (match: { id: number; kickoff_at: string }): Promise<MatchDetail | null> => {
  if (!db || match.kickoff_at < "2026-12-28" || Date.parse(match.kickoff_at) > Date.now() + 3_600_000) return null;
  const { data, error } = await db.from("match_details").select(DETAIL).eq("match_id", match.id).maybeSingle().overrideTypes<DetailRow, { merge: false }>();
  if (error && !missing(error.code)) fail("chi tiết trận", error.message);
  return data && toDetail(data);
});

type BacktestNumbers = { competition: string; seasons: string; matches: number; accuracy: number; baseline_accuracy: number; brier: number; baseline_brier: number };
/** `cup`: kết quả kiểm lại trên trận cúp liên giải; có thì mô hình mới khoá và hiện dự đoán các trận đó. */
export type Backtest = BacktestNumbers & { cup?: BacktestNumbers };

/** Kết quả kiểm lại của mô hình trận bản chính; tham số không đọc được từ web. */
export const getMatchModel = cache(async (): Promise<{ version: string; backtest: Backtest | null } | null> => {
  if (!db) return null;
  const { data, error } = await db.from("model_versions").select("version,backtest").eq("engine", "match").eq("status", "primary").maybeSingle();
  if (error) fail("phiên bản Radar AI", error.message);
  return data ? { version: String(data.version), backtest: data.backtest as Backtest | null } : null;
});

/** Các chặng chỉ có ở Champions League: hai suất của vòng phân hạng và bốn vòng đấu loại. */
const CUP_KINDS = ["top8", "top24", "last16", "quarter", "semi", "final"] as const;
export type SeasonOdds = { team_id: number; title: number; top4: number; relegation: number; mean_points: number | null } & Partial<Record<(typeof CUP_KINDS)[number], number>>;
export type SeasonForecast = { as_of: string; iterations: number; teams: SeasonOdds[] };

/** Lần mô phỏng mùa mới nhất của mô hình bản chính. null = chưa có lần nào. */
export const getSeasonForecast = cache(async (seasonId: number): Promise<SeasonForecast | null> => {
  if (!db) return null;
  const run = await db.from("simulation_runs").select("id,as_of,iterations").eq("season_id", seasonId).order("as_of", { ascending: false }).limit(1).maybeSingle();
  if (run.error) fail("lần mô phỏng mùa", run.error.message);
  if (!run.data) return null;
  const { data, error } = await db
    .from("probability_history")
    .select("probability,cause,outcome:question_outcomes!inner(team_id,question:questions!inner(kind))")
    .eq("simulation_run_id", run.data.id)
    .overrideTypes<{ probability: number; cause: { mean_points?: number } | null; outcome: { team_id: number; question: { kind: string } } }[], { merge: false }>();
  if (error) fail("xác suất cả mùa", error.message);
  const teams = new Map<number, SeasonOdds>();
  for (const row of data) {
    const id = row.outcome.team_id;
    const entry = teams.get(id) ?? { team_id: id, title: 0, top4: 0, relegation: 0, mean_points: null };
    const kind = row.outcome.question.kind;
    if (kind === "title" || kind === "top4" || kind === "relegation" || CUP_KINDS.some((k) => k === kind)) entry[kind as "title"] = Number(row.probability);
    if (row.cause?.mean_points !== undefined) entry.mean_points = row.cause.mean_points;
    teams.set(id, entry);
  }
  return { as_of: String(run.data.as_of), iterations: Number(run.data.iterations), teams: [...teams.values()] };
});

/**
 * Độ quan trọng của các trận, theo từng trận. Mỗi trận lấy từ lần mô phỏng mới nhất có tính nó, nên trận đã đá vẫn giữ con số cuối cùng trước giờ bóng lăn.
 * Cơ sở dữ liệu chưa có bảng (migration 0011 chưa chạy) thì trả rỗng thay vì làm hỏng trang.
 */
export const getMatchStakes = cache(async (matchIds: readonly number[]): Promise<{ stakes: Map<number, Stake[]>; iterations: number | null }> => {
  const out = new Map<number, Stake[]>();
  if (!db || matchIds.length === 0) return { stakes: out, iterations: null };
  const { data, error } = await db
    .from("match_stakes")
    .select("simulation_run_id,match_id,team_id,kind,p_if_home,p_if_draw,p_if_away,n_home,n_draw,n_away")
    .in("match_id", [...matchIds])
    .order("simulation_run_id", { ascending: false })
    .limit(1000)
    .overrideTypes<(Stake & { simulation_run_id: number })[], { merge: false }>();
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return { stakes: out, iterations: null };
    fail("độ quan trọng của trận", error.message);
  }
  const latest = new Map<number, number>();
  for (const r of data) {
    if (!latest.has(r.match_id)) latest.set(r.match_id, r.simulation_run_id);
    if (latest.get(r.match_id) !== r.simulation_run_id) continue;
    out.set(r.match_id, [...(out.get(r.match_id) ?? []), r]);
  }
  const first = data[0];
  return { stakes: out, iterations: first ? first.n_home + first.n_draw + first.n_away : null };
});

export type StakeRun = { as_of: string; rows: Stake[] };
/** Các lần mô phỏng gần nhất có tính trận này, mới nhất trước (khoảng 100 lần, hơn mười ngày). Bảng chỉ-thêm, nên bài viết từ mấy hôm trước vẫn so được với đúng lần mô phỏng lúc đó. */
export async function getStakeRuns(matchId: number): Promise<StakeRun[]> {
  if (!db) return [];
  const { data, error } = await db
    .from("match_stakes")
    .select("simulation_run_id,match_id,team_id,kind,p_if_home,p_if_draw,p_if_away,n_home,n_draw,n_away,run:simulation_runs!inner(as_of)")
    .eq("match_id", matchId)
    .order("simulation_run_id", { ascending: false })
    .limit(600)
    .overrideTypes<(Stake & { simulation_run_id: number; run: { as_of: string } })[], { merge: false }>();
  if (error) {
    if (missing(error.code)) return [];
    fail("các lần mô phỏng của trận", error.message);
  }
  const runs = new Map<number, StakeRun>();
  for (const { simulation_run_id, run, ...row } of data) {
    const entry = runs.get(simulation_run_id) ?? { as_of: run.as_of, rows: [] };
    entry.rows.push(row);
    runs.set(simulation_run_id, entry);
  }
  // Chạm giới hạn thì lần cũ nhất có thể thiếu dòng.
  const list = [...runs.values()];
  return data.length === 600 ? list.slice(0, -1) : list;
}

export type TrendPoint = { team_id: number; as_of: string; probability: number; backfilled: boolean };

/** Xác suất theo thời gian của vài đội cho một câu hỏi của mùa. Điểm ghi muộn hơn mốc của nó quá một ngày là điểm tính lại sau. */
export const getSeasonTrend = cache(async (seasonId: number, kind: "title" | "top4" | "relegation", teamIds: number[]): Promise<TrendPoint[]> => {
  if (!db || teamIds.length === 0) return [];
  const point = (team_id: number, r: { as_of: string; created_at: string; probability: number }): TrendPoint => ({ team_id, as_of: r.as_of, probability: Number(r.probability), backfilled: Date.parse(r.created_at) - Date.parse(r.as_of) > 86_400_000 });
  // Mỗi đội mỗi ngày một điểm, tính ở cơ sở dữ liệu (0061), nên cả mùa vẫn vừa một lượt đọc. Chưa có hàm thì đọc kiểu cũ.
  const daily = await db.rpc("season_trend", { p_season_id: seasonId, p_kind: kind, p_team_ids: teamIds }).limit(5000);
  if (!daily.error) return (daily.data as { team_id: number; as_of: string; created_at: string; probability: number }[]).map((r) => point(Number(r.team_id), r)).sort((x, y) => Date.parse(x.as_of) - Date.parse(y.as_of));
  if (daily.error.code !== "PGRST202") fail("xác suất theo thời gian", daily.error.message);
  const { data, error } = await db
    .from("probability_history")
    .select("as_of,created_at,probability,outcome:question_outcomes!inner(team_id,question:questions!inner(kind,season_id))")
    .eq("outcome.question.season_id", seasonId)
    .eq("outcome.question.kind", kind)
    .in("outcome.team_id", teamIds)
    .order("as_of", { ascending: false })
    .limit(1000) // lấy các điểm mới nhất: nếu vượt 1.000 dòng thì mất phần đầu mùa, không mất phần mới
    .overrideTypes<{ as_of: string; created_at: string; probability: number; outcome: { team_id: number } }[], { merge: false }>();
  if (error) fail("xác suất theo thời gian", error.message);
  return data.toReversed().map((r) => point(r.outcome.team_id, r));
});

const missing = (code: string | undefined) => code === "PGRST205" || code === "42P01";

export type SeasonSummary = { iterations: number; as_of: string; team_ranks: TeamRanks[]; rank_points: RankPoints[]; slots: Slot[]; playoff_rank: number | null; tie_decider: boolean };

/** Tóm tắt của lần mô phỏng mùa mới nhất (migration 0013). Chưa có bảng hoặc chưa có dòng nào thì trả null. */
export const getSeasonSummary = cache(async (seasonId: number): Promise<SeasonSummary | null> => {
  if (!db) return null;
  const [summary, season] = await Promise.all([
    db.from("simulation_summaries").select("team_ranks,rank_points,run:simulation_runs!inner(season_id,as_of,iterations)").eq("run.season_id", seasonId)
      .order("simulation_run_id", { ascending: false }).limit(1)
      .overrideTypes<{ team_ranks: TeamRanks[]; rank_points: RankPoints[]; run: { as_of: string; iterations: number } }[], { merge: false }>(),
    db.from("seasons").select("rules").eq("id", seasonId).maybeSingle(),
  ]);
  if (summary.error) {
    if (missing(summary.error.code)) return null;
    fail("tóm tắt mô phỏng", summary.error.message);
  }
  if (season.error) fail("luật giải", season.error.message);
  const row = summary.data[0];
  const rules = season.data?.rules as { slots?: Slot[]; playoff?: { relegation_rank?: number; tie_decider?: boolean } } | null;
  const slots = rules?.slots ?? [];
  const playoff_rank = typeof rules?.playoff?.relegation_rank === "number" ? rules.playoff.relegation_rank : null;
  return row ? { iterations: Number(row.run.iterations), as_of: String(row.run.as_of), team_ranks: row.team_ranks, rank_points: row.rank_points, slots, playoff_rank, tie_decider: rules?.playoff?.tie_decider === true } : null;
});

/** Lịch sử Radar Index của các đội, mới nhất trước khi cắt: quá 1.000 dòng thì mất phần cũ, không mất phần mới. */
/** Mốc đủ cho mức đổi 28 ngày của cả giải, tính từ trận đã xong gần nhất (không đọc đồng hồ). */
export const ratingsSince = (league: Pick<League, "matches">): string | undefined => {
  const last = league.matches.filter((m) => m.status === "finished").map((m) => Date.parse(m.kickoff_at)).sort((a, b) => b - a)[0];
  return last === undefined ? undefined : new Date(last - 40 * 86_400_000).toISOString();
};

export const getRatings = cache(async (teamIds: readonly number[], since?: string, until?: string): Promise<RatingPoint[]> => {
  if (!db || teamIds.length === 0) return [];
  let query = db.from("ratings").select("team_id,as_of,rating,rank_in_competition").in("team_id", [...teamIds]);
  // Cả giải thì chỉ hỏi khoảng cần dùng: 20 đội, mỗi lần mô phỏng một điểm, 1.000 dòng chỉ là 50 lần gần nhất.
  if (since) query = query.gte("as_of", since);
  if (until) query = query.lte("as_of", until);
  const { data, error } = await query.order("as_of", { ascending: false }).limit(1000);
  if (error) fail("Radar Index", error.message);
  return data.toReversed().map((r) => ({ team_id: Number(r.team_id), as_of: String(r.as_of), rating: Number(r.rating), rank: r.rank_in_competition === null ? null : Number(r.rank_in_competition) }));
});

/** Radar Index chung giữa các giải (migration 0032): lần chụp mới nhất và một lần chụp cũ hơn ít nhất 7 ngày, ưu tiên gần mốc 28 ngày. null = chưa có bảng hoặc chưa có lần chụp. */
export const getSharedIndex = cache(async (): Promise<SharedIndex | null> => {
  if (!db) return null;
  const latest = await db.from("shared_ratings").select("model_version_id,as_of").order("as_of", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (latest.error) {
    if (missing(latest.error.code)) return null;
    fail("Radar Index chung", latest.error.message);
  }
  if (!latest.data) return null;
  const model = Number(latest.data.model_version_id);
  const as_of = String(latest.data.as_of);
  const daysAgo = (n: number) => new Date(Date.parse(as_of) - n * 86_400_000).toISOString().slice(0, 10);
  const rowsAt = async (day: string, version: number) => {
    const { data, error } = await db!.from("shared_ratings").select("team_id,rating,rating_sd,rank").eq("model_version_id", version).eq("as_of", day).limit(1000);
    if (error) fail("Radar Index chung", error.message);
    return data.map((r) => ({ team_id: Number(r.team_id), rating: Number(r.rating), sd: Number(r.rating_sd), rank: Number(r.rank) }));
  };
  // Lần chụp cũ: mới nhất trong các lần cách ít nhất 28 ngày; chưa có thì lần cũ nhất cách ít nhất 7 ngày.
  // Không lọc theo phiên bản: sau khi đổi bản chính, lần chụp cũ là của bản trước, và cột "thay đổi" vẫn phải có số.
  const pick = async (from: string | null, to: string, ascending: boolean) => {
    let q = db!.from("shared_ratings").select("as_of,model_version_id").lte("as_of", to);
    if (from) q = q.gt("as_of", from);
    const { data, error } = await q.order("as_of", { ascending }).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) fail("Radar Index chung", error.message);
    return data ? { as_of: String(data.as_of), version: Number(data.model_version_id) } : null;
  };
  const old = (await pick(null, daysAgo(28), false)) ?? (await pick(daysAgo(28), daysAgo(7), true));
  const [rows, before] = await Promise.all([rowsAt(as_of, model), old ? rowsAt(old.as_of, old.version) : null]);
  return { as_of, rows, before: old && before ? { as_of: old.as_of, ratings: new Map(before.map((r) => [r.team_id, r.rating])) } : null };
});

/** Xác suất "tính lại sau" của các trận đã đá trong mùa (migration 0014). Chưa có bảng thì trả rỗng. */
export const getExpectations = cache(async (seasonId: number): Promise<Expectation[]> => {
  if (!db) return [];
  const { data, error } = await db.from("match_expectations").select("match_id,p_home,p_draw,p_away,match:matches!inner(season_id)").eq("match.season_id", seasonId).order("model_version_id", { ascending: false }).limit(1000);
  if (error) {
    if (missing(error.code)) return [];
    fail("xác suất tính lại", error.message);
  }
  return newestVersionOnly(data).map((r) => ({ match_id: Number(r.match_id), p_home: Number(r.p_home), p_draw: Number(r.p_draw), p_away: Number(r.p_away) }));
});

/** Bảng điểm cộng dồn của các dự đoán đã khoá, theo nguồn (migration 0010). */
export const getScoreTotals = cache(async (): Promise<Total[]> => {
  if (!db) return [];
  const { data, error } = await db.from("prediction_score_totals").select("source,scored,brier,hit_rate");
  if (error) {
    if (missing(error.code)) return [];
    fail("bảng điểm dự đoán", error.message);
  }
  return data.map((r) => ({ source: String(r.source), scored: Number(r.scored), brier: Number(r.brier), hit_rate: Number(r.hit_rate) }));
});

/** Độ khớp và so cặp trên dự đoán đã khoá (migration 0066). Rỗng khi cơ sở dữ liệu chưa có hai khung nhìn này. */
export const getLockedCalibration = cache(async (): Promise<{ bins: LockedBin[]; duel: Duel | null }> => {
  if (!db) return { bins: [], duel: null };
  const [bins, duel] = await Promise.all([
    db.from("prediction_calibration").select("source,bin,calls,said_sum,happened"),
    db.from("prediction_duel").select("matches,brier_model,brier_mystic,model_better_by,standard_error").maybeSingle(),
  ]);
  for (const e of [bins.error, duel.error]) if (e) { if (missing(e.code)) return { bins: [], duel: null }; fail("độ khớp dự đoán đã khoá", e.message); }
  const d = duel.data;
  return {
    bins: (bins.data ?? []).map((r) => ({ source: String(r.source), bin: Number(r.bin), calls: Number(r.calls), said_sum: Number(r.said_sum), happened: Number(r.happened) })),
    duel: d && d.brier_model !== null ? { matches: Number(d.matches), brier_model: Number(d.brier_model), brier_mystic: Number(d.brier_mystic), model_better_by: Number(d.model_better_by), standard_error: d.standard_error === null ? null : Number(d.standard_error) } : null,
  };
});

/** Kết quả và lựa chọn đã khoá của 1.000 trận gần nhất, cho bảng so tài trên máy người đọc. */
export const getAnswers = cache(async (): Promise<Answers> => {
  type Row = Shares & { match_id: number; source: string; kickoff_at: string; match: Pick<Match, "status" | "home_score" | "away_score" | "kickoff_at"> };
  const rows: Row[] = [];
  for (let from = 0; db && from < 2000; from += 1000) {
    const { data, error } = await db.from("predictions").select("match_id,source,p_home,p_draw,p_away,kickoff_at,match:matches!inner(status,home_score,away_score,kickoff_at)")
      .in("source", ["model", "mystic"]).eq("match.status", "finished").order("locked_at", { ascending: false }).order("id", { ascending: false }).range(from, from + 999).overrideTypes<Row[], { merge: false }>();
    if (error) fail("dự đoán đã có kết quả", error.message);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const picks = new Map<number, { match: Row["match"]; model?: Outcome | null; mystic?: Outcome | null }>();
  // Xếp từ bản mới nhất: bản khoá lại sau khi dời trận đứng trước và được giữ.
  for (const r of inForce(rows)) {
    const entry = picks.get(r.match_id) ?? { match: r.match };
    if (r.source === "model" || r.source === "mystic") entry[r.source] ??= modelPick({ p_home: Number(r.p_home), p_draw: Number(r.p_draw), p_away: Number(r.p_away) });
    picks.set(r.match_id, entry);
  }
  return Object.fromEntries([...picks].flatMap(([id, e]) => { const o = outcomeOf(e.match); return o ? [[String(id), packAnswer(o, e.model ?? null, e.mystic ?? null)]] : []; }));
});

/** Điểm của dự đoán đã khoá theo nguồn, giải và tuần (migration 0064). Rỗng khi cơ sở dữ liệu chưa có khung nhìn này. */
export const getScoreGroups = cache(async (): Promise<ScoreGroup[]> => {
  if (!db) return [];
  const { data, error } = await db.from("prediction_score_groups").select("source,league,week,scored,brier_sum,hits").limit(5000);
  if (error) {
    if (missing(error.code)) return [];
    fail("bảng điểm theo giải", error.message);
  }
  return data.map((r) => ({ source: String(r.source), league: String(r.league), week: String(r.week), scored: Number(r.scored), brier_sum: Number(r.brier_sum), hits: Number(r.hits) }));
});

/**
 * Mọi trận đã đá của mùa này ở các giải có mô hình, rút gọn thành (mức nghiêng, có đúng không), để trang trận nói được
 * "mô hình đúng bao nhiêu khi nghiêng cỡ này". Hàng nghìn trang trận dùng chung nên đọc một lần rồi giữ 10 phút.
 */
export const getFavourites = remember(600_000, async (): Promise<Favourite[]> => {
  const client = db;
  if (!client) return [];
  const models: readonly string[] = LEAGUES.map((l) => l.key);
  // Mùa đang hiện của mỗi giải: mùa đã bắt đầu gần nhất, như `loadCompetition`.
  const seasons = await client.from("seasons").select("id,competitions!inner(slug_en)").in("competitions.slug_en", models).lte("start_date", new Date().toISOString().slice(0, 10))
    .order("start_date", { ascending: false }).limit(1000).overrideTypes<{ id: number; competitions: { slug_en: string } }[], { merge: false }>();
  if (seasons.error) fail("mùa giải", seasons.error.message);
  const current = models.flatMap((key) => seasons.data.find((s) => s.competitions.slug_en === key)?.id ?? []);
  type Row = Expectation & { match: Pick<Match, "status" | "home_score" | "away_score" | "kickoff_at"> };
  const PAGE = 1000; // PostgREST trả tối đa 1.000 dòng mỗi lượt.
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client.from("match_expectations").select("match_id,p_home,p_draw,p_away,match:matches!inner(season_id,status,home_score,away_score,kickoff_at)")
      .in("match.season_id", current).order("match_id").order("model_version_id", { ascending: false }).range(from, from + PAGE - 1).overrideTypes<Row[], { merge: false }>();
    if (error) {
      if (missing(error.code)) return [];
      fail("xác suất tính lại", error.message);
    }
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  const latest = newestVersionOnly(rows);
  return favourites(latest.map((r) => ({ ...r.match, id: Number(r.match_id) })), latest.map((r) => ({ match_id: Number(r.match_id), p_home: Number(r.p_home), p_draw: Number(r.p_draw), p_away: Number(r.p_away) })));
});
