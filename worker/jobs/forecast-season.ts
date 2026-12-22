import { hashInputs } from "../../packages/engine/core/result.ts";
import { expectedGoals } from "../../packages/engine/index/lucas-index.ts";
import { parseMatchModelParams, rateSeasons, type SeasonHistory } from "../../packages/engine/match/predict.ts";
import { parseLeagueRules } from "../../packages/engine/rules/league.ts";
import { simulateSeasonStakes, type MatchStakes } from "../../packages/engine/sim/season.ts";
import type { Json } from "../../packages/engine/core/result.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import { COMPETITIONS } from "./ingest-football.ts";
import { currentSeason, loadPast, type DbMatch, type PredictDeps, type PredictStore } from "./predict-matches.ts";

export type ForecastRow = { kind: string; team_id: number; probability: number; cause: Json };
export type StakeRow = { match_id: number; team_id: number; kind: string; p_if_home: number | null; p_if_draw: number | null; p_if_away: number | null; n_home: number; n_draw: number; n_away: number };
export type ForecastStore = Pick<PredictStore, "startJob" | "finishJob" | "seasonId" | "matches" | "teamKeys" | "primaryModel"> & {
  rules(seasonId: number): Promise<Json>;
  /** Mốc thời gian và mã băm đầu vào của các lần mô phỏng đã ghi cho mùa với phiên bản mô hình này. */
  runs(seasonId: number, modelVersionId: number): Promise<{ as_of: string; inputs_hash: string }[]>;
  /** `as_of` rỗng = bây giờ; có giá trị = lần tính lại sau cho một mốc trong quá khứ. */
  record(run: { season_id: number; model_version_id: number; seed: number; iterations: number; inputs_hash: string; rows: ForecastRow[]; as_of: string | null }): Promise<void>;
  /** Các trận đã có độ quan trọng trong lần mô phỏng mới nhất mang mã băm này. Ném lỗi khi cơ sở dữ liệu chưa có migration 0011. */
  stakeMatches(seasonId: number, modelVersionId: number, inputsHash: string): Promise<number[]>;
  recordStakes(seasonId: number, modelVersionId: number, inputsHash: string, rows: StakeRow[]): Promise<void>;
};
export type ForecastDeps = {
  store: ForecastStore;
  provider: PredictDeps["provider"];
  iterations?: number;
  /** Tính lại cho từng tuần từ đầu mùa, mỗi mốc chỉ dùng kết quả đã có tới lúc đó. Chạy một lần để biểu đồ có lịch sử. */
  backfill?: boolean;
  now?: Date;
  log?: (line: string) => void;
};

const WEEK = 7 * 86_400_000;
const STAKES_WINDOW = 10 * 86_400_000; // tính độ quan trọng cho các trận đá trong mười ngày tới: đủ phủ một vòng đấu
const STAKES_MAX = 20;

/** Đổi kết quả đếm của engine thành dòng ghi: mỗi đội trong trận, mỗi suất, ba xác suất theo kết quả trận. */
export function stakeRows(stakes: MatchStakes[], fixtures: { id: number; home_team_id: number; away_team_id: number }[]): StakeRow[] {
  return stakes.flatMap((s) => {
    const m = fixtures[s.fixture]!;
    const o = s.outcomes;
    const kinds = [...new Set([o.home, o.draw, o.away].flatMap((x) => Object.keys(x.home)))];
    return (["home", "away"] as const).flatMap((side) =>
      kinds.map((kind) => {
        const p = (x: typeof o.home) => (x.n > 0 ? round6(x[side][kind] ?? 0) : null);
        return { match_id: m.id, team_id: side === "home" ? m.home_team_id : m.away_team_id, kind, p_if_home: p(o.home), p_if_draw: p(o.draw), p_if_away: p(o.away), n_home: o.home.n, n_draw: o.draw.n, n_away: o.away.n };
      }),
    );
  });
}
const clamp = (x: number) => Math.min(Math.max(x, 0.15), 6);
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
const done = (m: DbMatch): m is DbMatch & { home_score: number; away_score: number } => m.status === "finished" && m.home_score !== null && m.away_score !== null;

/** Các mốc thứ Ba 00:00 UTC từ sau trận đầu mùa tới trước `now`; bỏ mốc không có kết quả mới so với mốc trước. */
export function weeklyCutoffs(matches: DbMatch[], now: Date): string[] {
  const played = matches.filter(done).map((m) => Date.parse(m.kickoff_at)).sort((a, b) => a - b);
  if (played.length === 0) return [];
  const first = new Date(played[0]!);
  let t = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate() + ((9 - first.getUTCDay()) % 7 || 7));
  const out: string[] = [];
  let seen = 0;
  for (; t < now.getTime(); t += WEEK) {
    const count = played.filter((k) => k < t).length;
    if (count > seen) out.push(new Date(t).toISOString());
    seen = count;
  }
  return out;
}

/** Mô phỏng phần còn lại của mùa mỗi khi có kết quả mới. Đầu vào không đổi thì không chạy lại. */
export async function forecastSeasons(deps: ForecastDeps): Promise<{ failures: string[]; warnings: string[] }> {
  const { store, provider, iterations = 10_000, backfill = false, now = new Date(), log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];

  for (const c of COMPETITIONS) {
    const seasonId = await store.seasonId(provider.name, c.key);
    const model = await store.primaryModel("match");
    if (seasonId === null || !model) continue; // việc khoá dự đoán đã báo hai trường hợp này
    const rulesJson = await store.rules(seasonId);
    if (rulesJson === null) continue; // chưa khai báo luật giải thì chưa mô phỏng
    const all = (await store.matches(seasonId)).filter((m) => m.status !== "cancelled");
    const earlier = await store.runs(seasonId, model.id);

    // Mỗi mốc là một cách nhìn mùa giải: trận đá từ mốc trở đi coi như chưa đá.
    const views: { as_of: string | null; matches: DbMatch[] }[] = [];
    if (backfill) {
      const have = new Set(earlier.map((r) => Date.parse(r.as_of)));
      for (const cut of weeklyCutoffs(all, now)) {
        if (have.has(Date.parse(cut))) continue;
        views.push({ as_of: cut, matches: all.map((m) => (Date.parse(m.kickoff_at) < Date.parse(cut) ? m : { ...m, status: "scheduled", home_score: null, away_score: null })) });
      }
    }
    views.push({ as_of: null, matches: all });

    let past: SeasonHistory[] | null = null;
    for (const view of views) {
      const played = view.matches.filter(done);
      const left = view.matches.filter((m) => !done(m));
      if (left.length === 0 || played.length === 0) continue;
      // Mã băm chỉ cần phần có thể đổi: kết quả mùa này, lịch còn lại, luật, phiên bản mô hình.
      const inputs_hash = await hashInputs({
        model: model.version, iterations, rules: rulesJson,
        played: played.map((m) => [m.id, m.home_score, m.away_score]), left: left.map((m) => m.id),
      });
      const latest = [...earlier].sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of))[0];
      const unchanged = view.as_of === null && latest?.inputs_hash === inputs_hash;
      // Độ quan trọng chỉ tính cho hiện tại, cho các trận sắp đá. Cùng hạt giống nên tính lại cho ra đúng lần mô phỏng đã ghi.
      const watch = view.as_of !== null ? [] : left
        .map((m, k) => ({ k, id: m.id, at: Date.parse(m.kickoff_at), open: m.status === "scheduled" }))
        .filter((x) => x.open && x.at > now.getTime() && x.at <= now.getTime() + STAKES_WINDOW)
        .sort((a, b) => a.at - b.at).slice(0, STAKES_MAX);
      let missing = watch;
      if (unchanged && watch.length > 0) {
        try {
          const have = new Set(await store.stakeMatches(seasonId, model.id, inputs_hash));
          missing = watch.filter((x) => !have.has(x.id));
        } catch (error) {
          warnings.push(`stakes:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
          missing = [];
        }
      }
      if (unchanged && missing.length === 0) continue;

      const job = await store.startJob(`forecast:${c.code}`);
      let records = 0;
      let failure: string | null = null;
      try {
        const params = parseMatchModelParams(model.params);
        const rules = parseLeagueRules(rulesJson);
        past ??= await loadPast(store, provider, c);
        const strength = rateSeasons([...past, currentSeason(view.matches)], params);
        const rating = (id: number) => strength.ratings.get(id) ?? (() => { throw new Error(`Chưa có Index cho đội ${id}`); })();
        const team_ids = [...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))];
        const seed = parseInt(inputs_hash.slice(0, 8), 16);
        const { forecast, stakes } = simulateSeasonStakes({
          team_ids, rules, rho: params.rho, seed, iterations,
          played: played.map(({ home_team_id, away_team_id, home_score, away_score }) => ({ home_team_id, away_team_id, home_score, away_score })),
          fixtures: left.map((m) => {
            const g = expectedGoals(rating(m.home_team_id).rating, rating(m.away_team_id).rating, false, { base_home: strength.base_home, base_away: strength.base_away, per_point: params.per_point });
            return { home_team_id: m.home_team_id, away_team_id: m.away_team_id, home_goals: clamp(g.home_goals), away_goals: clamp(g.away_goals) };
          }),
          uncertainty: { sd: Object.fromEntries(team_ids.map((id) => [id, rating(id).sd])), per_point: params.per_point },
        }, watch.map((x) => x.k));
        const rows: ForecastRow[] = forecast.flatMap((f) =>
          Object.entries(f.slots).map(([kind, p]) => ({ kind, team_id: f.team_id, probability: round6(p), cause: kind === "title" ? { mean_points: Math.round(f.mean_points * 10) / 10 } : null })),
        );
        if (!unchanged) {
          await store.record({ season_id: seasonId, model_version_id: model.id, seed, iterations, inputs_hash, rows, as_of: view.as_of });
          records = rows.length;
          earlier.push({ as_of: view.as_of ?? now.toISOString(), inputs_hash });
        }
        if (watch.length > 0) {
          // Thiếu migration 0011 thì dự báo mùa vẫn được ghi; chỉ cảnh báo.
          try {
            const stakeRowsOut = stakeRows(stakes, left);
            await store.recordStakes(seasonId, model.id, inputs_hash, stakeRowsOut);
            records += stakeRowsOut.length;
            log(`Độ quan trọng ${c.code}: ${watch.length} trận sắp đá`);
          } catch (error) {
            warnings.push(`stakes:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        if (!unchanged) log(`Dự báo mùa ${c.code}${view.as_of ? ` (tính lại cho ${view.as_of.slice(0, 10)})` : ""}: ${iterations} lần mô phỏng, còn ${left.length} trận`);
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
        // Nguồn trục trặc thì lần chạy sau làm lại; lỗi khác là lỗi của mình.
        (error instanceof ProviderBlocked || /football-data\.org trả/.test(failure) ? warnings : failures).push(`forecast:${c.code}: ${failure}`);
      }
      await store.finishJob(job, { records, error: failure });
      if (failure) break;
    }
  }
  return { failures, warnings };
}
