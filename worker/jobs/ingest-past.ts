import type { Fetched, NormalizedMatch } from "../ingest/types.ts";
import type { JobStore } from "./ingest-finance.ts";

export type PastRow = { key: string; year: number; played_on: string; home_key: string; away_key: string; home_score: number; away_score: number };
export type PastStore = Pick<JobStore, "startJob" | "finishJob"> & {
  lastSuccess(job: string): Promise<number | null>;
  /** null: cơ sở dữ liệu chưa có migration 0025. */
  ingestPastResults(source: string, seasonKey: string, rows: PastRow[]): Promise<{ added: number; unchanged: number; skipped: number } | null>;
};
type Provider = { name: string; matchesBySeason(competition: string, season: string): Promise<Fetched<NormalizedMatch[]>> };

/** Mùa đã xong không đổi nữa. Hỏi lại mỗi 30 ngày để bắt đội mới lên hạng (mã đội vừa có) và mùa vừa khép lại. */
const EVERY = 30 * 24 * 3_600_000;

/** Trận đã xong có tỉ số 90 phút thành một dòng lịch sử. Ngày lấy theo giờ UTC của giờ bóng lăn. */
export const pastRows = (year: string, matches: NormalizedMatch[]): PastRow[] =>
  matches.flatMap((m) =>
    m.status === "finished" && m.score_90
      ? [{ key: m.provider_key, year: Number(year), played_on: m.kickoff_at.slice(0, 10), home_key: m.home.key, away_key: m.away.key, home_score: m.score_90.home, away_score: m.score_90.away }]
      : [],
  );

/**
 * Nạp kết quả các mùa trước của từng giải để kể lịch sử đối đầu. Không lưu bản thô: mỗi mùa 380 trận, mà mọi thứ cần dùng đã nằm trong bảng.
 * Thiếu phần này không làm hỏng trang, nên mọi lỗi chỉ là cảnh báo. Chưa có migration thì dừng ngay, không gọi nguồn.
 */
export async function ingestPast(deps: {
  store: PastStore; provider: Provider; competitions: { code: string; key: string; history: readonly string[] }[];
  now?: () => number; log?: (line: string) => void;
}): Promise<{ warnings: string[] }> {
  const { store, provider, now = Date.now, log = console.log } = deps;
  const warnings: string[] = [];
  for (const c of deps.competitions) {
    const name = `ingest-past:${c.code}`;
    const last = await store.lastSuccess(name);
    if (last !== null && now() - last < EVERY) continue;
    // Hỏi cơ sở dữ liệu trước khi gọi nguồn: chưa có migration thì khỏi tốn hạn mức.
    if ((await store.ingestPastResults(provider.name, c.key, [])) === null) {
      log("Mùa trước: cơ sở dữ liệu chưa có migration 0025, bỏ qua");
      break;
    }
    const job = await store.startJob(name);
    let records = 0;
    let failure: string | null = null;
    try {
      const sum = { added: 0, skipped: 0 };
      for (const year of c.history) {
        const r = (await store.ingestPastResults(provider.name, c.key, pastRows(year, (await provider.matchesBySeason(c.code, year)).data)))!;
        sum.added += r.added;
        sum.skipped += r.skipped;
      }
      records = sum.added;
      log(`Mùa trước ${c.code}: thêm ${sum.added} trận, bỏ qua ${sum.skipped} trận có đội không còn trong kho`);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      warnings.push(`${name}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
  }
  return { warnings };
}
