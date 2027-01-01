import type { BoardScore } from "../ingest/highlightly/client.ts";

/** Giải cần hỏi lúc này (`board_next`, 0074), đã trừ vào hạn ngày trước khi gọi. */
export type BoardJob = { league: string; day: string };
export type BoardDeps = { next(): Promise<BoardJob[]>; ask(league: string, day: string): Promise<BoardScore[]>; save(rows: BoardScore[]): Promise<number> };
export type BoardRun = { leagues: number; rows: number; changed: number; error?: string };

/**
 * Bảng tỉ số cả giải: các giải được hỏi cùng lúc rồi ghi một lần, nên mười trận cùng giờ có tỉ số mới trong cùng vài giây.
 * Không ném lỗi: một giải hỏng thì các giải khác vẫn ghi; hỏng hết thì lượt hỏi chi tiết từng trận tự lo phần tỉ số sau hai phút rưỡi.
 */
export async function runBoard({ next, ask, save }: BoardDeps): Promise<BoardRun> {
  const run: BoardRun = { leagues: 0, rows: 0, changed: 0 };
  const fail = (e: unknown) => { run.error = e instanceof Error ? e.message : String(e); };
  try {
    const jobs = await next();
    run.leagues = jobs.length;
    const got = await Promise.allSettled(jobs.map((j) => ask(j.league, j.day)));
    const rows = got.flatMap((g) => (g.status === "fulfilled" ? g.value : (fail(g.reason), [])));
    run.rows = rows.length;
    if (rows.length > 0) run.changed = await save(rows);
  } catch (e) { fail(e); }
  return run;
}
