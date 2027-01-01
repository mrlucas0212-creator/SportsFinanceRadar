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

/** Hạn lời gọi mỗi lần chạy của gói Workers miễn phí. */
const SUBREQUESTS = 50;
/** Tính từ lúc bắt đầu lượt trước. Không dùng hai lịch: Cloudflare gọi trễ hơn đầu phút hàng chục giây, và lịch thứ hai tương đương lịch đầu thì không chạy (đo 01/01/2027). */
export const HALF_MINUTE = 30_000;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Nguồn nhanh: bảng cả giải trước, để bàn vừa vào được hỏi người ghi ngay trong lượt này. Trả số lời gọi đã dùng.
 * `spent`: số lời gọi đã dùng trước đó. `again`: còn một lượt nữa, nên chừa phần cho bảng của lượt ấy.
 */
async function fast(env: Env & { HIGHLIGHTLY_KEY: string }, spent: number, again: boolean): Promise<number> {
  const board = await runBoard(boardDeps(env));
  if (board.leagues > 0 || board.error) console.log(JSON.stringify({ board }));
  const cost = 2 + board.leagues, used = spent + cost;
  // Mỗi việc ba lời gọi: nhận việc, hỏi nguồn, ghi. Thêm một lời gọi để biết đã hết việc.
  const most = Math.floor((SUBREQUESTS - used - (again ? cost : 0) - 1) / 3);
  const run = most > 0 ? await runDetails(detailDeps(env), most) : { used: 0, done: [] };
  if (run.done.length > 0) console.log(JSON.stringify(run));
  return used + 3 * run.done.length + 1;
}

const worker = {
  async scheduled(_: unknown, env: Env): Promise<void> {
    // Nguồn chính hỏng thì phần nguồn nhanh vẫn chạy.
    let failed: unknown, asked = true;
    try {
      const run = await runLive(deps(env));
      asked = run.asked;
      // Nhật ký chỉ ghi khi có trận, để đọc được độ trễ của nguồn: giờ có thay đổi so với giờ trên sân.
      if (run.asked) console.log(JSON.stringify(run));
    } catch (error) { failed = error; }
    if (env.HIGHLIGHTLY_KEY) {
      const keyed = { ...env, HIGHLIGHTLY_KEY: env.HIGHLIGHTLY_KEY }, start = Date.now();
      const spent = await fast(keyed, 3, asked);
      // Lượt giữa phút chỉ khi có trận trong giờ. Chờ không tốn CPU; nhịp thật do cơ sở dữ liệu quyết theo số lượt còn lại.
      if (asked) {
        await wait(Math.max(0, start + HALF_MINUTE - Date.now()));
        await fast(keyed, spent, false);
      }
    }
    if (failed) throw failed;
  },
};
export default worker;
