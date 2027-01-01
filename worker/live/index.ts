import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { createHighlightly, HIGHLIGHTLY_LIMITS } from "../ingest/highlightly/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { COMPETITIONS } from "../jobs/competitions.ts";
import { runBoard, type BoardDeps, type BoardJob } from "./board.ts";
import { runDetails, type DetailDeps, type Job } from "./details.ts";
import { runLive, type LiveRow } from "./live.ts";

/**
 * Worker riêng, chạy theo lịch mỗi phút, không có địa chỉ công khai. Gọi thẳng REST thay vì thư viện, vì gói miễn phí cho 10 ms CPU mỗi lượt.
 * Nó không cầm khoá service: `LIVE_KEY` chỉ đổi được tỉ số của trận đang trong giờ (0049) và ghi chi tiết của trận vừa được giao (0069).
 */
export type Env = { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; LIVE_KEY: string; FOOTBALL_DATA_ORG_KEY: string; /** Không có thì chỉ cập nhật tỉ số. */ HIGHLIGHTLY_KEY?: string };
const SOURCE = "football-data-org";
/** Cộng với việc nạp trên GitHub (8 lần mỗi phút) vẫn dưới hạn 10 của gói. Mỗi lượt chỉ gọi một lần. */
const LIMITS = { per_minute: 8, per_day: 1440 };

const restOf = (env: Env) => async (path: string, init: RequestInit = {}) => {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json", ...init.headers }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Cơ sở dữ liệu trả ${res.status}`);
  return res.json();
};

export function deps(env: Env) {
  const rest = restOf(env);
  const provider = createFootballDataOrg({ api_key: env.FOOTBALL_DATA_ORG_KEY, acquire: createRateLimiter(LIMITS), rate_waits: 0, fetch: (...a) => fetch(...a) });
  return {
    due: async (from: string, to: string) => ((await rest(`matches?select=id&status=in.(scheduled,live,halftime)&kickoff_at=gte.${from}&kickoff_at=lte.${to}&limit=100`)) as unknown[]).length,
    matches: (from: string, to: string) => provider.matchesBetween(COMPETITIONS.map((c) => c.code), from, to),
    send: async (rows: LiveRow[]) => Number(await rest("rpc/live_update", { method: "POST", body: JSON.stringify({ p_key: env.LIVE_KEY, p_source: SOURCE, p_rows: rows }) })),
  };
}

const sourceOf = (env: { HIGHLIGHTLY_KEY: string }) => createHighlightly({ api_key: env.HIGHLIGHTLY_KEY, acquire: createRateLimiter(HIGHLIGHTLY_LIMITS), fetch: (...a) => fetch(...a) });
const rpcOf = (env: Env) => { const rest = restOf(env); return (name: string, body: object) => rest(`rpc/${name}`, { method: "POST", body: JSON.stringify({ p_key: env.LIVE_KEY, ...body }) }); };

export function detailDeps(env: Env & { HIGHLIGHTLY_KEY: string }): DetailDeps {
  const rpc = rpcOf(env);
  // Hàng chờ của bộ giới hạn chỉ cách nhau một phần tư giây: một lượt có tám việc, hạn thật nằm ở cơ sở dữ liệu.
  return { source: sourceOf(env), next: async () => (await rpc("detail_next", {})) as Job | null, save: async (p_kind, p_match_id, p) => Number(await rpc("detail_save", { p_kind, p_match_id, p })) };
}
export function boardDeps(env: Env & { HIGHLIGHTLY_KEY: string }): BoardDeps {
  const rpc = rpcOf(env), source = sourceOf(env);
  return { next: async () => (await rpc("board_next", {})) as BoardJob[], ask: source.board, save: async (p) => Number(await rpc("board_save", { p })) };
}

/** Nguồn nhanh: bảng cả giải trước, để bàn vừa vào được hỏi người ghi ngay trong lượt này. Mỗi lượt tối đa 9 + 25 lời gọi, dưới hạn 50 của gói. */
async function fast(env: Env): Promise<void> {
  if (!env.HIGHLIGHTLY_KEY) return;
  const keyed = { ...env, HIGHLIGHTLY_KEY: env.HIGHLIGHTLY_KEY };
  const board = await runBoard(boardDeps(keyed));
  if (board.leagues > 0 || board.error) console.log(JSON.stringify({ board }));
  const run = await runDetails(detailDeps(keyed));
  if (run.done.length > 0) console.log(JSON.stringify(run));
}

/** Lịch thứ hai trong `wrangler.live.json`: Cloudflare không hẹn được dưới một phút, nên lượt này đợi rồi mới hỏi. Chờ không tốn CPU.
 * Đợi tính từ lúc được gọi, không tính từ `scheduledTime`: Cloudflare gọi trễ hơn đầu phút 34 tới 38 giây (đo 30/12 và 01/01), canh theo đầu phút thì hai lượt dồn vào nhau.
 * Lượt kia hỏi nguồn nhanh khoảng tám giây sau khi được gọi (chờ nhịp của football-data.org), nên đợi 38 giây để hai lượt cách nhau nửa phút.
 */
export const HALF = "0-59 * * * *";
export const HALF_WAIT = 38_000;
const worker = {
  async scheduled(event: { cron?: string }, env: Env): Promise<void> {
    if (event.cron === HALF) {
      await new Promise((done) => setTimeout(done, HALF_WAIT));
      return fast(env);
    }
    try {
      const run = await runLive(deps(env));
      // Nhật ký chỉ ghi khi có trận, để đọc được độ trễ của nguồn: giờ có thay đổi so với giờ trên sân.
      if (run.asked) console.log(JSON.stringify(run));
    } finally {
      // Nguồn chính hỏng thì phần này vẫn chạy.
      await fast(env);
    }
  },
};
export default worker;
