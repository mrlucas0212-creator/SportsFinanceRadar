import { forecastMatch, parseMatchModelParams, rateSeasons, type MatchModelParams, type SeasonHistory } from "../../packages/engine/match/predict.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import { COMPETITIONS, type Competition } from "./ingest-football.ts";
import { currentSeason, loadPast, type DbMatch, type PredictDeps, type PredictStore } from "./predict-matches.ts";

/**
 * Xác suất trước trận "tính lại sau" cho các trận đã đá: mô hình hiện tại, chỉ dùng kết quả có trước ngày đá.
 * Đây KHÔNG phải dự đoán đã khoá và không vào sổ cái. Nó cho biết kết quả nào bất ngờ và đội nào được nhiều điểm hơn mức mô hình chờ đợi.
 */
export type ExpectationRow = { match_id: number; p_home: number; p_draw: number; p_away: number; home_rating: number; away_rating: number };
export type ExpectStore = Pick<PredictStore, "startJob" | "finishJob" | "seasonId" | "matches" | "teamKeys" | "primaryModel"> & {
  /** Các trận đã có dòng với phiên bản mô hình này. Ném lỗi khi cơ sở dữ liệu chưa có migration 0014. */
  expected(modelVersionId: number, matchIds: number[]): Promise<number[]>;
  recordExpectations(modelVersionId: number, rows: ExpectationRow[]): Promise<void>;
};

const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
const finished = (m: DbMatch) => m.status === "finished" && m.home_score !== null && m.away_score !== null;
const dayOf = (iso: string) => iso.slice(0, 10);

/**
 * Đi từng ngày thi đấu (UTC): Index của ngày đó chỉ tính từ các trận đá trước ngày đó, rồi dự báo các trận trong ngày.
 * Trận cùng ngày không nhìn thấy nhau, kể cả khi đá sớm hơn vài giờ.
 */
export function walkForward(past: SeasonHistory[], all: DbMatch[], params: MatchModelParams, wanted: Set<number>): ExpectationRow[] {
  const days = [...new Set(all.filter((m) => finished(m) && wanted.has(m.id)).map((m) => dayOf(m.kickoff_at)))].sort();
  return days.flatMap((day) => {
    const before = all.map((m) => (dayOf(m.kickoff_at) < day ? m : { ...m, status: "scheduled", home_score: null, away_score: null }));
    const strength = rateSeasons([...past, currentSeason(before)], params);
    return all.filter((m) => finished(m) && wanted.has(m.id) && dayOf(m.kickoff_at) === day).map((m) => {
      const f = forecastMatch(strength, m.home_team_id, m.away_team_id, params);
      const p_home = round6(f.p_home);
      const p_draw = round6(f.p_draw);
      return { match_id: m.id, p_home, p_draw, p_away: round6(1 - p_home - p_draw), home_rating: Math.round(f.home.rating * 10) / 10, away_rating: Math.round(f.away.rating * 10) / 10 };
    });
  });
}

/** Bù xác suất tính lại cho mọi trận đã đá mà chưa có. Thiếu bảng hoặc nguồn trục trặc thì chỉ cảnh báo: đây không phải việc gấp. */
export async function fillExpectations(deps: { store: ExpectStore; provider: PredictDeps["provider"]; competitions?: readonly Competition[]; log?: (line: string) => void }): Promise<{ failures: string[]; warnings: string[] }> {
  const { store, provider, log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];
  for (const c of deps.competitions ?? COMPETITIONS) {
    const seasonId = await store.seasonId(provider.name, c.key);
    const model = await store.primaryModel("match");
    if (seasonId === null || !model) continue;
    const all = (await store.matches(seasonId)).filter((m) => m.status !== "cancelled");
    const done = all.filter(finished);
    let missing: DbMatch[];
    try {
      const have = new Set(await store.expected(model.id, done.map((m) => m.id)));
      missing = done.filter((m) => !have.has(m.id));
    } catch (error) {
      warnings.push(`expect:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (missing.length === 0) continue;
    const job = await store.startJob(`expect:${c.code}`);
    let records = 0;
    let failure: string | null = null;
    try {
      const rows = walkForward(await loadPast(store, provider, c), all, parseMatchModelParams(model.params), new Set(missing.map((m) => m.id)));
      await store.recordExpectations(model.id, rows);
      records = rows.length;
      log(`Xác suất tính lại ${c.code}: ${rows.length} trận`);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      (error instanceof ProviderBlocked || /football-data\.org trả/.test(failure) ? warnings : failures).push(`expect:${c.code}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
  }
  return { failures, warnings };
}
