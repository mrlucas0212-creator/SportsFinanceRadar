import { hashInputs, type Json } from "../../packages/engine/core/result.ts";
import type { RatedMatch } from "../../packages/engine/index/lucas-index.ts";
import { forecastMatch, forecastRange, outcomeFrequencies, parseMatchModelParams, rateSeasons, rateTogether, type ModelReasons, type SeasonHistory } from "../../packages/engine/match/predict.ts";
import { parseDate } from "../../packages/mystic/sports/athletes.ts";
import { localDate, matchReading, type MysticReasons, type SquadMember } from "../../packages/mystic/sports/match-reading.ts";
import { lockInForce } from "../../lib/lock-in-force.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import type { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { COMPETITIONS, MODELLED, type Behind, type Competition } from "./ingest-football.ts";
import type { JobStore } from "./ingest-finance.ts";

export type DbMatch = {
  id: number;
  /** Số lượt ở giải và ở vòng phân hạng của cúp; tên vòng ở vòng đấu loại. Nơi không cần thì không đọc. */
  round?: string | null;
  kickoff_at: string;
  kickoff_confirmed?: boolean;
  status: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
  /** `extra.score_90`: tỉ số sau 90 phút, khác tỉ số cuối khi trận có hiệp phụ. */
  extra?: { score_90?: { home: number; away: number; half?: { home: number; away: number } } | null } | null;
};
export type PredictionRow = {
  match_id: number;
  source: "model" | "mystic";
  model_version_id: number | null;
  p_home: number;
  p_draw: number;
  p_away: number;
  scoreline: Json;
  reasons: Json;
};
export type PredictStore = JobStore & {
  seasonId(source: string, seasonKey: string): Promise<number | null>;
  matches(seasonId: number): Promise<DbMatch[]>;
  /** Mã đội của nguồn → mã đội Lucas. */
  teamKeys(source: string): Promise<Map<string, number>>;
  /** `kickoff_at`: giờ bóng lăn lúc khoá. Trận dời từ 24 giờ thì bản đó hết hiệu lực và trận được khoá lại. */
  locked(matchIds: number[]): Promise<{ match_id: number; source: string; model_version_id?: number | null; kickoff_at?: string }[]>;
  /** `backtest.cup` có thì mô hình đã được kiểm trên trận cúp liên giải. */
  primaryModel(engine: "match"): Promise<{ id: number; version: string; params: Json; backtest?: Json } | null>;
  /**
   * Các phiên bản đang chạy bóng: khoá dự đoán thật như bản chính nhưng không công khai (RLS giấu, sổ cái và thẻ ảnh bỏ qua).
   * Dùng để so với bản chính trên cùng trận trước khi quyết định thay. Kho chưa hỗ trợ thì không khai.
   */
  shadowModels?(engine: "match"): Promise<{ id: number; version: string; params: Json }[]>;
  /** Cầu thủ đang có tên trong đội hình mùa này và có ngày sinh. */
  squads(seasonId: number): Promise<{ team_id: number; slug: string; name: string; born: string }[]>;
  /** Giờ khoá và mã băm do cơ sở dữ liệu đóng dấu; trận đã tới giờ đá thì bị từ chối. */
  lock(rows: PredictionRow[]): Promise<void>;
};

export type PredictDeps = {
  store: PredictStore;
  provider: Pick<ReturnType<typeof createFootballDataOrg>, "name" | "matchesBySeason">;
  /** Mặc định là mọi giải trong `MODELLED`; nơi chạy thật chỉ đưa các giải đã khai báo. */
  competitions?: readonly Competition[];
  /** Khoá dự đoán khi còn chừng này giờ tới giờ bóng lăn. Khoá muộn để tính được kết quả mới nhất. */
  window_hours?: number;
  /** Các giải nạp trận hỏng ở lượt này. Không khai thì coi như mọi giải đều vừa nạp xong. */
  behind?: Behind;
  now?: () => number;
  log?: (line: string) => void;
};

const HOUR = 3_600_000;
/** Còn ít hơn chừng này mà chưa khoá được thì là lỗi; sớm hơn thì lần chạy sau còn kịp. */
const URGENT = 12 * HOUR;
/**
 * Dự đoán đã khoá thì không sửa được, nên thiếu kết quả mới thì đợi lượt nạp sau thay vì khoá bằng số cũ. Chỉ đợi khi còn xa giờ đá hơn mức này
 * (bằng `LOCK_DUE_HOURS`, để việc kiểm trang không báo nhầm là khoá hỏng).
 */
const CAN_WAIT = 48 * HOUR;
/** Nạp hỏng liền quá chừng này thì coi là nguồn đã chết: không khoá dự đoán mới nữa (kiến trúc 10.3). */
const SOURCE_DEAD = 24 * HOUR;
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
/** Cột xác suất giữ 6 số lẻ và phải cộng lại đúng 1. */
const shares = (p: { p_home: number; p_draw: number; p_away: number }) => {
  const p_home = round6(p.p_home);
  const p_draw = round6(p.p_draw);
  return { p_home, p_draw, p_away: round6(1 - p_home - p_draw) };
};

/** Tỉ số hiệp một, khi có, đi kèm trận đưa cho engine. */
const halves = (half: { home: number; away: number } | undefined) => (half ? { home_half: half.home, away_half: half.away } : {});

/** Các mùa trước, lấy thẳng từ nguồn và không lưu: đội đã rời giải không có trong bảng đội. */
export async function loadPast(
  store: Pick<PredictStore, "teamKeys">,
  provider: PredictDeps["provider"],
  c: Competition,
  /** Dùng chung giữa nhiều giải để một đội ngoài bảng đội của Lucas có cùng một mã ở mọi giải. */
  outsiders = new Map<string, number>(),
): Promise<SeasonHistory[]> {
  const keys = await store.teamKeys(provider.name);
  const teamId = (key: string) => keys.get(key) ?? outsiders.get(key) ?? (outsiders.set(key, -(outsiders.size + 1)), outsiders.get(key)!);
  let nextId = -1;
  const seasons: SeasonHistory[] = [];
  for (const year of c.history) {
    const got = (await provider.matchesBySeason(c.code, year)).data;
    const matches: RatedMatch[] = got.flatMap((m) =>
      m.status === "finished" && m.score_90
        ? [{ match_id: nextId--, kickoff_at: m.kickoff_at, home_team_id: teamId(m.home.key), away_team_id: teamId(m.away.key), home_score: m.score_90.home, away_score: m.score_90.away, neutral: false, ...halves(m.score_90.half) }]
        : [],
    );
    if (matches.length === 0) throw new Error(`Nguồn không trả trận nào của mùa ${year}`);
    seasons.push({ team_ids: [...new Set(got.flatMap((m) => [teamId(m.home.key), teamId(m.away.key)]))], start: got.map((m) => m.kickoff_at).sort()[0]!, matches });
  }
  return seasons;
}

/** Mùa hiện tại, từ cơ sở dữ liệu. */
export function currentSeason(all: DbMatch[]): SeasonHistory {
  return {
    team_ids: [...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))],
    start: all.map((m) => m.kickoff_at).sort()[0]!,
    matches: all.flatMap((m) =>
      // Mô hình học theo tỉ số 90 phút, như các mùa cũ đọc từ nhà cung cấp (`score_90`).
      m.status === "finished" && m.home_score !== null && m.away_score !== null
        ? [{ match_id: m.id, kickoff_at: m.kickoff_at, home_team_id: m.home_team_id, away_team_id: m.away_team_id, home_score: m.extra?.score_90?.home ?? m.home_score, away_score: m.extra?.score_90?.away ?? m.away_score, neutral: false, ...halves(m.extra?.score_90?.half) }]
        : [],
    ),
  };
}

export async function loadSeasons(store: Pick<PredictStore, "teamKeys">, provider: PredictDeps["provider"], c: Competition, all: DbMatch[]): Promise<SeasonHistory[]> {
  return [...(await loadPast(store, provider, c)), currentSeason(all)];
}

/** Kết quả kiểm lại cho cúp liên giải trong `backtest` của mô hình; không có thì chưa được khoá trận cúp. */
export const cupBacktest = (backtest: Json | undefined): Json | null =>
  backtest && typeof backtest === "object" && !Array.isArray(backtest) && backtest.cup && typeof backtest.cup === "object" ? backtest.cup : null;

/** Lịch sử cho một giải cúp: các mùa cũ và mùa này của từng giải quốc nội, cùng các mùa cũ và mùa này của cúp. */
export async function loadShared(store: Pick<PredictStore, "teamKeys" | "seasonId" | "matches">, provider: PredictDeps["provider"], c: Competition, all: DbMatch[], known: readonly Competition[] = COMPETITIONS): Promise<{ domestic: RatedMatch[]; cup: RatedMatch[]; leagues: number; current: Map<string, number[]> }> {
  const outsiders = new Map<string, number>();
  const domestic: RatedMatch[] = [];
  /** Đội của mùa này theo từng giải, kể cả cúp. */
  const current = new Map<string, number[]>();
  const leagues = known.filter((l) => c.shared_with?.includes(l.code));
  if (leagues.length !== c.shared_with?.length) throw new Error(`Giải ${c.code} cần các giải ${c.shared_with?.join(", ")}`);
  for (const l of leagues) {
    const seasonId = await store.seasonId(provider.name, l.key);
    if (seasonId === null) throw new Error(`Chưa khai báo mùa ${l.key}`);
    const season = currentSeason(await store.matches(seasonId));
    current.set(l.code, season.team_ids);
    domestic.push(...(await loadPast(store, provider, l, outsiders)).flatMap((s) => s.matches), ...season.matches);
  }
  current.set(c.code, currentSeason(all).team_ids);
  const cup = [...(await loadPast(store, provider, c, outsiders)).flatMap((s) => s.matches), ...currentSeason(all).matches];
  return { domestic, cup, leagues: leagues.length, current };
}

/** Mốc khoá đang dùng thật: bốn ngày trước giờ bóng lăn, để bài nhận định ra sớm (anh Lucas quyết 26/12/2026). Khoá sớm thì bỏ lỡ kết quả đá trong bốn ngày đó. */
export const LOCK_HOURS = 96;

/** Khoá dự đoán của mô hình và bài đọc ngày cho các trận sắp đá. Mỗi trận, mỗi nguồn chỉ khoá một lần; trận dời ngày thì khoá lại cho ngày mới. */
export async function predictMatches(deps: PredictDeps): Promise<{ failures: string[]; warnings: string[] }> {
  const { store, provider, competitions = MODELLED, window_hours = 48, behind = new Map(), now = Date.now, log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];

  for (const c of competitions) {
    const seasonId = await store.seasonId(provider.name, c.key);
    if (seasonId === null) {
      failures.push(`predict:${c.code}: chưa khai báo mùa ${c.key}`);
      continue;
    }
    const all = await store.matches(seasonId);
    const at = now();
    // Trận chưa chốt giờ mang giờ tạm của nguồn: khoá theo giờ đó là khoá sai thời điểm.
    const open = all.filter((m) => m.status === "scheduled" && m.kickoff_confirmed !== false && Date.parse(m.kickoff_at) > at && Date.parse(m.kickoff_at) <= at + window_hours * HOUR);
    if (open.length === 0) continue;
    // Cúp liên giải dùng kết quả của mọi giải góp vào Index chung, nên một giải nạp hỏng là cúp cũng thiếu số.
    const stale = [c.code, ...(c.shared_with ?? [])].filter((code) => behind.has(code));
    const dead = stale.filter((code) => { const last = behind.get(code) ?? null; return last === null || at - last > SOURCE_DEAD; });
    if (dead.length > 0) {
      const soonest = Math.min(...open.map((m) => Date.parse(m.kickoff_at)));
      (soonest - at < URGENT ? failures : warnings).push(`predict:${c.code}: không khoá dự đoán mới vì quá ${SOURCE_DEAD / HOUR} giờ chưa nạp được trận (${dead.join(", ")})`);
      continue;
    }
    // Đội đang đá, hoặc đã đá mà kết quả chưa về, thì trận sau của đội đó cũng đợi.
    const pending = new Set(all.filter((m) => ["scheduled", "live", "halftime"].includes(m.status) && m.kickoff_confirmed !== false && Date.parse(m.kickoff_at) <= at).flatMap((m) => [m.home_team_id, m.away_team_id]));
    const due = open.filter((m) => Date.parse(m.kickoff_at) - at <= CAN_WAIT || (stale.length === 0 && !pending.has(m.home_team_id) && !pending.has(m.away_team_id)));
    if (due.length < open.length) log(`Dự đoán ${c.code}: đợi kết quả mới, chưa xét khoá ${open.length - due.length} trận còn xa giờ đá`);
    if (due.length === 0) continue;
    const kickoffs = new Map(due.map((m) => [m.id, m.kickoff_at]));
    const lockedRows = (await store.locked(due.map((m) => m.id))).filter((r) => r.kickoff_at === undefined || lockInForce(r.kickoff_at, kickoffs.get(r.match_id)!));
    const done = new Set(lockedRows.map((r) => `${r.match_id}:${r.source}`));
    const model = await store.primaryModel("match");
    // Cúp liên giải: chỉ mô hình, và chỉ khi mô hình đã được kiểm trên trận cúp. Chưa kiểm thì im lặng bỏ qua.
    const cup = Boolean(c.shared_with);
    if (cup && !(model && cupBacktest(model.backtest))) continue;
    // Mỗi trận chỉ có MỘT dự đoán chính thức của Radar AI. Dòng "model" nào không thuộc một bản đang chạy bóng là dòng chính thức,
    // kể cả khi phiên bản khoá nó đã nghỉ: đổi bản chính giữa chừng không được khoá lại trận đã khoá, nếu không bảng điểm đếm trận đó hai lần.
    // Kho không trả mã phiên bản (kho cũ, bài thử) thì coi mọi dòng "model" là chính thức.
    const shadowList = model ? ((await store.shadowModels?.("match")) ?? []) : [];
    const shadowIds = new Set(shadowList.map((s) => s.id));
    const official = new Set(lockedRows.filter((r) => r.source === "model" && (r.model_version_id == null || !shadowIds.has(r.model_version_id))).map((r) => r.match_id));
    const byVersion = new Set(lockedRows.filter((r) => r.source === "model" && r.model_version_id != null).map((r) => `${r.match_id}:${r.model_version_id}`));
    const forModel = model ? due.filter((m) => !official.has(m.id)) : [];
    // Bản bóng chỉ chạy ở giải quốc nội và chỉ khi đã có bản chính để so.
    const shadows = cup ? [] : shadowList.map((s) => ({ model: s, todo: due.filter((m) => !byVersion.has(`${m.id}:${s.id}`)) })).filter((s) => s.todo.length > 0);
    const forMystic = cup ? [] : due.filter((m) => !done.has(`${m.id}:mystic`));
    if (!model) warnings.push(`predict:${c.code}: chưa có mô hình trận bản chính, chỉ khoá bài đọc ngày`);
    if (forModel.length + forMystic.length + shadows.length === 0) continue;

    const job = await store.startJob(`predict:${c.code}`);
    let records = 0;
    let failure: string | null = null;
    try {
      const shared = cup ? await loadShared(store, provider, c, all) : null;
      const seasons = shared ? [] : await loadSeasons(store, provider, c, all);
      const played = shared ? [...shared.domestic, ...shared.cup] : seasons.flatMap((s) => s.matches);
      const rows: PredictionRow[] = [];

      for (const { model: version, todo } of [...(model && forModel.length > 0 ? [{ model, todo: forModel }] : []), ...shadows]) {
        const params = parseMatchModelParams(version.params);
        const strength = shared ? rateTogether(shared.domestic, shared.cup, params, { team_ids: [...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))], as_of: new Date(at).toISOString() }) : rateSeasons(seasons, params);
        const history = await hashInputs(played.map((m) => [m.kickoff_at, m.home_team_id, m.away_team_id, m.home_score, m.away_score]));
        for (const m of todo) {
          const f = forecastMatch(strength, m.home_team_id, m.away_team_id, params);
          // Khoảng 90% chỉ ghi cho giải quốc nội: đã kiểm cho Champions League 29/12/2026 và chưa đạt (khoảng quá hẹp).
          const spread = shared ? null : forecastRange(strength, m.home_team_id, m.away_team_id, params, m.kickoff_at);
          const trim = ([low, high]: [number, number]): [number, number] => [Math.round(low * 1000) / 1000, Math.round(high * 1000) / 1000];
          const side = (s: { rating: number; sd: number }) => ({ rating: Math.round(s.rating), sd: Math.round(s.sd) });
          const reasons: ModelReasons = {
            home: side(f.home), away: side(f.away),
            expected_goals: { home: Math.round(f.expected_goals.home * 100) / 100, away: Math.round(f.expected_goals.away * 100) / 100 },
            history: { seasons: shared ? c.history.length + 1 : seasons.length, matches: played.length },
            ...(spread && { range: { level: spread.level, home: trim(spread.home), draw: trim(spread.draw), away: trim(spread.away) } }),
            ...(shared ? { shared: { leagues: shared.leagues, cup_matches: shared.cup.length } } : {}),
            inputs_hash: await hashInputs({ history, model: version.version, home: m.home_team_id, away: m.away_team_id }),
          };
          rows.push({ match_id: m.id, source: "model", model_version_id: version.id, ...shares(f), scoreline: f.scorelines.map((s) => ({ ...s, p: round6(s.p) })), reasons });
        }
      }

      if (forMystic.length > 0) {
        const base = outcomeFrequencies(played);
        const squads = new Map<number, SquadMember[]>();
        for (const p of await store.squads(seasonId)) squads.set(p.team_id, [...(squads.get(p.team_id) ?? []), { slug: p.slug, name: p.name, born: parseDate(p.born) }]);
        for (const m of forMystic) {
          const { p_home, p_draw, p_away, ...reading } = matchReading(localDate(m.kickoff_at, c.zone), squads.get(m.home_team_id) ?? [], squads.get(m.away_team_id) ?? [], base);
          const reasons: MysticReasons = { ...reading, zone: c.zone, base };
          rows.push({ match_id: m.id, source: "mystic", model_version_id: null, ...shares({ p_home, p_draw, p_away }), scoreline: null, reasons: reasons as unknown as Json });
        }
      }

      await store.lock(rows);
      records = rows.length;
      log(`Dự đoán ${c.code}: khoá ${forModel.length} của mô hình, ${forMystic.length} bài đọc ngày${shadows.length ? `, ${shadows.map((s) => `${s.todo.length} của bản bóng ${s.model.version}`).join(", ")}` : ""}`);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      const soonest = Math.min(...due.map((m) => Date.parse(m.kickoff_at)));
      const urgent = error instanceof ProviderBlocked || soonest - at < URGENT;
      (urgent ? failures : warnings).push(`predict:${c.code}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
  }
  return { failures, warnings };
}
