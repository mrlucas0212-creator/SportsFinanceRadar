import { createHash } from "node:crypto";
import type { Json } from "../../packages/engine/core/result.ts";
import { fetchOfficial, OFFICIAL_SOURCES, SourceHttpError, type Observation, type OfficialSource } from "../ingest/official/finance.ts";

export type FinanceIndicator = { id: number; source_key: string; provider_key: string; frequency: "daily" | "monthly" | "yearly" };

/** Sổ chạy việc và dữ liệu thô, dùng chung cho mọi việc nạp. */
export type JobStore = {
  startJob(job: string): Promise<number>;
  finishJob(id: number, result: { records: number; error: string | null }): Promise<void>;
  saveRaw(row: { provider: string; endpoint: string; params_hash: string; body: Json; job_run_id: number }): Promise<void>;
};

/** Những gì việc nạp cần ở cơ sở dữ liệu. */
export type FinanceStore = JobStore & {
  indicators(): Promise<FinanceIndicator[]>;
  lastPeriod(indicatorId: number): Promise<string | null>;
  firstPeriod(indicatorId: number): Promise<string | null>;
  /** Trả số dòng mới hoặc đã đổi. */
  ingest(source: string, key: string, rows: Pick<Observation, "period" | "value">[]): Promise<number>;
};

export type FinanceDeps = {
  store: FinanceStore;
  acquire: () => Promise<void>;
  blsKey?: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
};

const DAY = 86_400_000;
/** Kỳ mới nhất cũ hơn mức này thì coi là nguồn ngừng cập nhật. Tính cả độ trễ công bố và ngày nghỉ. */
const STALE_DAYS = { daily: 10, monthly: 100, yearly: 900 } as const;
/** Lấy hụt mà số đang có vẫn trong hạn này thì chỉ ghi nhận, không báo động: hôm sau lấy lại là đủ. */
const FRESH_DAYS = { daily: 5, monthly: 75, yearly: 600 } as const;
/**
 * Chuỗi cần cả lịch sử, kèm kỳ đầu tiên nguồn có. Mốc so khi chấm câu hỏi ngưỡng tính từ toàn bộ quá khứ; chỉ hai năm thì mốc quá dễ vượt.
 * Kho chưa có tới kỳ này thì lần chạy đó xin lại từ đầu; có đủ rồi thì trở về nhịp 30 ngày.
 */
const HISTORY_FROM: Record<string, string> = { "ecb:D.USD.EUR.SP00.A": "1999-01-04", "bls:CUUR0000SA0": "2005-01-01" };
const RETRY_WAITS = [30_000, 120_000];

const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Chỉ thử lại lỗi tạm thời. Nguồn từ chối (403), báo quá nhiều (429) hay đổi dạng dữ liệu thì dừng ngay. */
function isTemporary(error: unknown): boolean {
  if (error instanceof SourceHttpError) return error.status >= 500;
  return error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError");
}

/** Nạp mọi chỉ số của các nguồn chính thức. Một chỉ số lỗi không chặn chỉ số khác; trả danh sách lỗi để nơi gọi báo. */
export async function ingestFinance(deps: FinanceDeps): Promise<{ saved: number; failures: string[]; warnings: string[] }> {
  const { store, acquire, sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)), now = Date.now, log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];
  const daysOld = (period: string) => Math.floor((now() - Date.parse(period)) / DAY);
  let saved = 0;

  const read = async (source: OfficialSource, key: string, since: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fetchOfficial(source, key, { acquire, since, ...(deps.blsKey && { blsKey: deps.blsKey }), ...(deps.fetch && { fetch: deps.fetch }) });
      } catch (error) {
        const wait = RETRY_WAITS[attempt];
        if (wait === undefined || !isTemporary(error)) throw error;
        log(`${source} ${key}: ${String(error)}; thử lại sau ${wait / 1000} giây`);
        await sleep(wait);
      }
    }
  };

  for (const indicator of await store.indicators()) {
    if (!Object.hasOwn(OFFICIAL_SOURCES, indicator.source_key)) continue;
    const source = indicator.source_key as OfficialSource;
    const name = `${source}:${indicator.provider_key}`;
    const job = await store.startJob(`ingest-finance:${name}`);
    let records = 0;
    let failure: string | null = null;
    let last: string | null = null;
    try {
      last = await store.lastPeriod(indicator.id);
      // Lùi 30 ngày để bắt các số được nguồn sửa lại; lần đầu lấy hai năm.
      const from = HISTORY_FROM[name];
      const first = from === undefined ? null : await store.firstPeriod(indicator.id);
      // BLS chỉ trả lịch sử dài khi có khoá; không có thì giữ nhịp thường.
      const filling = from !== undefined && (first === null || first > from) && (source !== "bls" || Boolean(deps.blsKey));
      const since = filling ? from : dateOf(last ? Date.parse(last) - 30 * DAY : now() - 730 * DAY);
      const { url, raw, data } = await read(source, indicator.provider_key, since);
      if (data.length === 0) throw new Error("Nguồn không trả giá trị nào");
      records = await store.ingest(source, indicator.provider_key, data.map(({ period, value }) => ({ period, value })));
      // Phản hồi thô là bằng chứng của các dòng vừa ghi; không có gì mới thì không cần giữ.
      if (records > 0) {
        await store.saveRaw({
          provider: source,
          endpoint: url.split("?")[0]!,
          params_hash: createHash("sha256").update(url.replace(/registrationkey=[^&]*/, "")).digest("hex"),
          body: { text: raw },
          job_run_id: job,
        });
      }
      // Lượt lấy lại lịch sử có thể chỉ trả phần cũ; kho đã có số mới hơn thì xét theo số đó.
      const got = data.at(-1)!.period;
      const newest = filling && last !== null && last > got ? last : got;
      last = newest;
      const age = daysOld(newest);
      if (age > STALE_DAYS[indicator.frequency]) throw new Error(`Số mới nhất là ${newest}, đã ${age} ngày không có số mới`);
      log(`${name}: thêm ${records} dòng, mới nhất ${newest}`);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      // BLS chép lại khoá trong câu báo khoá sai.
      if (deps.blsKey) failure = failure.replaceAll(deps.blsKey, "***");
      const harmless = last !== null && daysOld(last) <= FRESH_DAYS[indicator.frequency];
      (harmless ? warnings : failures).push(`${name}: ${failure}`);
    }
    saved += records;
    await store.finishJob(job, { records, error: failure });
  }
  return { saved, failures, warnings };
}
