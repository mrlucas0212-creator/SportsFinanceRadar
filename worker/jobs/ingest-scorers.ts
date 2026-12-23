import { createHash } from "node:crypto";
import type { Json } from "../../packages/engine/core/result.ts";
import type { Fetched, NormalizedScorer } from "../ingest/types.ts";
import type { JobStore } from "./ingest-finance.ts";

export type ScorerStore = JobStore & {
  lastSuccess(job: string): Promise<number | null>;
  /** null: cơ sở dữ liệu chưa có migration 0023. */
  ingestScorers(source: string, seasonKey: string, rows: NormalizedScorer[]): Promise<{ added: number; unchanged: number; skipped: number } | null>;
};
type Provider = { name: string; scorers(competition: string, season: string): Promise<Fetched<NormalizedScorer[]>> };

/** Con số chỉ đổi sau mỗi vòng đấu: mỗi giải hỏi nguồn một lần mỗi ngày, năm lời gọi trong hạn mức miễn phí. */
const EVERY = 20 * 3_600_000;

/**
 * Nạp danh sách ghi bàn của từng giải. Thiếu số liệu này không làm hỏng phần còn lại của trang, nên mọi lỗi chỉ là cảnh báo.
 * Cơ sở dữ liệu chưa có migration thì dừng ngay, không gọi nguồn cho các giải còn lại.
 */
export async function ingestScorers(deps: {
  store: ScorerStore; provider: Provider; competitions: { code: string; season: string; key: string }[];
  now?: () => number; log?: (line: string) => void;
}): Promise<{ warnings: string[] }> {
  const { store, provider, now = Date.now, log = console.log } = deps;
  const warnings: string[] = [];
  for (const c of deps.competitions) {
    const name = `ingest-scorers:${c.code}`;
    const last = await store.lastSuccess(name);
    if (last !== null && now() - last < EVERY) continue;
    const job = await store.startJob(name);
    let records = 0;
    let failure: string | null = null;
    let stop = false;
    try {
      const got = await provider.scorers(c.code, c.season);
      const r = await store.ingestScorers(provider.name, c.key, got.data);
      if (r === null) {
        failure = "chưa có migration 0023";
        stop = true;
        log("Ghi bàn: cơ sở dữ liệu chưa có migration 0023, bỏ qua");
      } else {
        records = r.added;
        if (r.added > 0) await store.saveRaw({ provider: provider.name, endpoint: got.endpoint, job_run_id: job, body: got.raw as Json, params_hash: createHash("sha256").update(new URLSearchParams(got.params).toString()).digest("hex") });
        log(`Ghi bàn ${c.code}: ${got.data.length} cầu thủ, ${r.added} người có số mới${r.skipped > 0 ? `, bỏ qua ${r.skipped} người chưa có trong đội hình` : ""}`);
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      warnings.push(`${name}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
    if (stop) break;
  }
  return { warnings };
}
