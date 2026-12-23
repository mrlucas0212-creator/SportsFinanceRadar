import { parseMatchModelParams, rateTogether } from "../../packages/engine/match/predict.ts";
import { CUPS, type Competition } from "./ingest-football.ts";
import { cupBacktest, loadShared, type PredictDeps, type PredictStore } from "./predict-matches.ts";

/**
 * Lucas Index chung của mọi câu lạc bộ đang đá năm giải quốc nội và cúp liên giải, mỗi ngày (UTC) chụp một lần.
 * Chỉ chạy khi mô hình bản chính đã được kiểm trên trận cúp: chưa kiểm thì Index giữa các giải chưa đáng tin để đem ra so.
 */
export type SharedRow = { team_id: number; rating: number; rating_sd: number; rank: number };
export type SharedStore = Pick<PredictStore, "startJob" | "finishJob" | "seasonId" | "matches" | "teamKeys" | "primaryModel"> & {
  /** Ngày chụp gần nhất (YYYY-MM-DD) của phiên bản mô hình này; null khi chưa có. Ném lỗi khi cơ sở dữ liệu chưa có migration 0032. */
  sharedIndexDate(modelVersionId: number): Promise<string | null>;
  recordSharedIndex(modelVersionId: number, asOf: string, rows: SharedRow[]): Promise<void>;
};

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Xếp các đội của mùa này theo Index chung. Đội chưa đá trận nào trong lịch sử thì chưa có điểm và không vào bảng. */
export function rankShared(strength: ReturnType<typeof rateTogether>, teamIds: Iterable<number>): SharedRow[] {
  return [...new Set(teamIds)].flatMap((id) => strength.ratings.get(id) ?? []).sort((a, b) => b.rating - a.rating || a.team_id - b.team_id)
    .map((r, k) => ({ team_id: r.team_id, rating: round1(r.rating), rating_sd: round1(r.sd), rank: k + 1 }));
}

export async function recordSharedIndex(deps: { store: SharedStore; provider: PredictDeps["provider"]; cups?: readonly Competition[]; now?: () => number; log?: (line: string) => void }): Promise<{ warnings: string[] }> {
  const { store, provider, cups = CUPS, now = Date.now, log = console.log } = deps;
  const warnings: string[] = [];
  for (const c of cups) {
    const model = await store.primaryModel("match");
    const seasonId = await store.seasonId(provider.name, c.key);
    if (!model || !cupBacktest(model.backtest) || seasonId === null) continue;
    const today = new Date(now()).toISOString().slice(0, 10);
    try {
      const last = await store.sharedIndexDate(model.id);
      if (last !== null && last >= today) continue;
    } catch (error) {
      warnings.push(`shared-index:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    const job = await store.startJob(`shared-index:${c.code}`);
    let records = 0;
    let failure: string | null = null;
    try {
      const shared = await loadShared(store, provider, c, await store.matches(seasonId));
      const rows = rankShared(rateTogether(shared.domestic, shared.cup, parseMatchModelParams(model.params)), [...shared.current.values()].flat());
      await store.recordSharedIndex(model.id, today, rows);
      records = rows.length;
      log(`Index chung ${c.code}: ${rows.length} đội, ngày ${today}`);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      warnings.push(`shared-index:${c.code}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
  }
  return { warnings };
}
