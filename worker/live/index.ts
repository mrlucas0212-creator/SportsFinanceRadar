import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { createHighlightly, HIGHLIGHTLY_LIMITS } from "../ingest/highlightly/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { COMPETITIONS } from "../jobs/competitions.ts";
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

export function detailDeps(env: Env & { HIGHLIGHTLY_KEY: string }): DetailDeps {
  const rest = restOf(env), rpc = (name: string, body: object) => rest(`rpc/${name}`, { method: "POST", body: JSON.stringify({ p_key: env.LIVE_KEY, ...body }) });
  // Hàng chờ của bộ giới hạn chỉ cách nhau một phần tư giây: một lượt có tám việc, hạn thật nằm ở cơ sở dữ liệu.
  const source = createHighlightly({ api_key: env.HIGHLIGHTLY_KEY, acquire: createRateLimiter(HIGHLIGHTLY_LIMITS), fetch: (...a) => fetch(...a) });
  return { source, next: async () => (await rpc("detail_next", {})) as Job | null, save: async (p_kind, p_match_id, p) => Number(await rpc("detail_save", { p_kind, p_match_id, p })) };
}

const worker = {
  async scheduled(_: unknown, env: Env): Promise<void> {
    try {
      const run = await runLive(deps(env));
      // Nhật ký chỉ ghi khi có trận, để đọc được độ trễ của nguồn: giờ có thay đổi so với giờ trên sân.
      if (run.asked) console.log(JSON.stringify(run));
    } finally {
      // Sau tỉ số, để bàn vừa ghi nhận được hỏi người ghi ngay trong lượt này. Tỉ số hỏng thì phần này vẫn chạy.
      if (env.HIGHLIGHTLY_KEY) {
        const run = await runDetails(detailDeps({ ...env, HIGHLIGHTLY_KEY: env.HIGHLIGHTLY_KEY }));
        if (run.done.length > 0) console.log(JSON.stringify(run));
      }
    }
  },
};
export default worker;
