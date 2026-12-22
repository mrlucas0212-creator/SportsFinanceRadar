import { hashInputs } from "../../packages/engine/core/result.ts";
import { expectedGoals } from "../../packages/engine/index/lucas-index.ts";
import { parseMatchModelParams, rateSeasons } from "../../packages/engine/match/predict.ts";
import { parseLeagueRules } from "../../packages/engine/rules/league.ts";
import { simulateSeason } from "../../packages/engine/sim/season.ts";
import type { Json } from "../../packages/engine/core/result.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import { COMPETITIONS } from "./ingest-football.ts";
import { loadSeasons, type PredictDeps, type PredictStore } from "./predict-matches.ts";

export type ForecastRow = { kind: string; team_id: number; probability: number; cause: Json };
export type ForecastStore = Pick<PredictStore, "startJob" | "finishJob" | "seasonId" | "matches" | "teamKeys" | "primaryModel"> & {
  rules(seasonId: number): Promise<Json>;
  /** Mã băm đầu vào của lần mô phỏng gần nhất của mùa với phiên bản mô hình này. */
  lastHash(seasonId: number, modelVersionId: number): Promise<string | null>;
  record(run: { season_id: number; model_version_id: number; seed: number; iterations: number; inputs_hash: string; rows: ForecastRow[] }): Promise<void>;
};
export type ForecastDeps = { store: ForecastStore; provider: PredictDeps["provider"]; iterations?: number; log?: (line: string) => void };

const clamp = (x: number) => Math.min(Math.max(x, 0.15), 6);
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** Mô phỏng phần còn lại của mùa mỗi khi có kết quả mới. Đầu vào không đổi thì không chạy lại. */
export async function forecastSeasons(deps: ForecastDeps): Promise<{ failures: string[]; warnings: string[] }> {
  const { store, provider, iterations = 10_000, log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];

  for (const c of COMPETITIONS) {
    const seasonId = await store.seasonId(provider.name, c.key);
    const model = await store.primaryModel("match");
    if (seasonId === null || !model) continue; // việc khoá dự đoán đã báo hai trường hợp này
    const rulesJson = await store.rules(seasonId);
    if (rulesJson === null) continue; // chưa khai báo luật giải thì chưa mô phỏng
    const all = (await store.matches(seasonId)).filter((m) => m.status !== "cancelled");
    const played = all.flatMap((m) => (m.status === "finished" && m.home_score !== null && m.away_score !== null ? [{ ...m, home_score: m.home_score, away_score: m.away_score }] : []));
    const left = all.filter((m) => m.status !== "finished");
    if (left.length === 0 || played.length === 0) continue;
    // Mã băm chỉ cần phần có thể đổi: kết quả mùa này, lịch còn lại, luật, phiên bản mô hình.
    const inputs_hash = await hashInputs({
      model: model.version, iterations, rules: rulesJson,
      played: played.map((m) => [m.id, m.home_score, m.away_score]), left: left.map((m) => m.id),
    });
    if ((await store.lastHash(seasonId, model.id)) === inputs_hash) continue;

    const job = await store.startJob(`forecast:${c.code}`);
    let records = 0;
    let failure: string | null = null;
    try {
      const params = parseMatchModelParams(model.params);
      const rules = parseLeagueRules(rulesJson);
      const strength = rateSeasons(await loadSeasons(store, provider, c, all), params);
      const rating = (id: number) => strength.ratings.get(id) ?? (() => { throw new Error(`Chưa có Index cho đội ${id}`); })();
      const team_ids = [...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))];
      const seed = parseInt(inputs_hash.slice(0, 8), 16);
      const forecast = simulateSeason({
        team_ids, rules, rho: params.rho, seed, iterations,
        played: played.map(({ home_team_id, away_team_id, home_score, away_score }) => ({ home_team_id, away_team_id, home_score, away_score })),
        fixtures: left.map((m) => {
          const g = expectedGoals(rating(m.home_team_id).rating, rating(m.away_team_id).rating, false, { base_home: strength.base_home, base_away: strength.base_away, per_point: params.per_point });
          return { home_team_id: m.home_team_id, away_team_id: m.away_team_id, home_goals: clamp(g.home_goals), away_goals: clamp(g.away_goals) };
        }),
        uncertainty: { sd: Object.fromEntries(team_ids.map((id) => [id, rating(id).sd])), per_point: params.per_point },
      });
      const rows: ForecastRow[] = forecast.flatMap((f) =>
        Object.entries(f.slots).map(([kind, p]) => ({ kind, team_id: f.team_id, probability: round6(p), cause: kind === "title" ? { mean_points: Math.round(f.mean_points * 10) / 10 } : null })),
      );
      await store.record({ season_id: seasonId, model_version_id: model.id, seed, iterations, inputs_hash, rows });
      records = rows.length;
      log(`Dự báo mùa ${c.code}: ${iterations} lần mô phỏng, còn ${left.length} trận`);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      // Nguồn trục trặc thì lần chạy sau làm lại; lỗi khác là lỗi của mình.
      (error instanceof ProviderBlocked || /football-data\.org trả/.test(failure) ? warnings : failures).push(`forecast:${c.code}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
  }
  return { failures, warnings };
}
