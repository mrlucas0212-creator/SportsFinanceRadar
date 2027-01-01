import type { Highlightly } from "../ingest/highlightly/client.ts";

/** Việc do cơ sở dữ liệu giao (`detail_next`, 0069), đã trừ vào hạn ngày trước khi gọi. */
export type Job = { kind: "find" | "lineups" | "detail"; match_id: number | null; key: string | null; league: string; day: string; used: number };
export type DetailDeps = { next(): Promise<Job | null>; save(kind: Job["kind"], matchId: number | null, p: unknown): Promise<number>; source: Highlightly };
export type DetailRun = { used: number; done: string[] };

/** Mỗi lượt tối đa tám việc; tỉ số của loạt trận cùng giờ do bảng cả giải lo (`board.ts`). Cộng cả hai vẫn dưới 50 lời gọi mỗi lượt của gói Workers miễn phí. */
const PER_RUN = 8;

/** Nguồn hỏng thì dừng lượt này; cơ sở dữ liệu tự giao lại sau. Không bao giờ ném lỗi: chi tiết là phần thêm, không được làm hỏng việc cập nhật tỉ số. */
export async function runDetails({ next, save, source }: DetailDeps, most = PER_RUN): Promise<DetailRun> {
  const run: DetailRun = { used: 0, done: [] };
  try {
    for (let i = 0; i < Math.min(most, PER_RUN); i++) {
      const job = await next();
      if (!job) break;
      run.used = job.used;
      const got = job.kind === "find" ? await source.find(job.league, job.day) : job.kind === "lineups" ? await source.lineups(job.key!) : await source.detail(job.key!);
      const saved = got === null ? 0 : await save(job.kind, job.match_id, got);
      run.done.push(`${job.kind} ${job.match_id ?? job.league}: ${got === null ? "chưa có" : saved}`);
    }
  } catch (error) { run.done.push(`LỖI ${error instanceof Error ? error.message : String(error)}`); }
  return run;
}
