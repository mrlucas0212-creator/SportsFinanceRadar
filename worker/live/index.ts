import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { COMPETITIONS } from "../jobs/competitions.ts";
import { runLive, type LiveRow } from "./live.ts";

/**
 * Worker riêng, chạy theo lịch mỗi phút, không có địa chỉ công khai. Gọi thẳng REST thay vì thư viện, vì gói miễn phí cho 10 ms CPU mỗi lượt.
 * Nó không cầm khoá service: `LIVE_KEY` chỉ đổi được tỉ số của trận đang trong giờ (0049).
 */
export type Env = { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; LIVE_KEY: string; FOOTBALL_DATA_ORG_KEY: string };
const SOURCE = "football-data-org";
/** Cộng với việc nạp trên GitHub (8 lần mỗi phút) vẫn dưới hạn 10 của gói. Mỗi lượt chỉ gọi một lần. */
const LIMITS = { per_minute: 8, per_day: 1440 };

export function deps(env: Env) {
  const rest = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json", ...init.headers }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Cơ sở dữ liệu trả ${res.status}`);
    return res.json();
  };
  const provider = createFootballDataOrg({ api_key: env.FOOTBALL_DATA_ORG_KEY, acquire: createRateLimiter(LIMITS), rate_waits: 0, fetch: (...a) => fetch(...a) });
  return {
    due: async (from: string, to: string) => ((await rest(`matches?select=id&status=in.(scheduled,live,halftime)&kickoff_at=gte.${from}&kickoff_at=lte.${to}&limit=100`)) as unknown[]).length,
    matches: (from: string, to: string) => provider.matchesBetween(COMPETITIONS.map((c) => c.code), from, to),
    send: async (rows: LiveRow[]) => Number(await rest("rpc/live_update", { method: "POST", body: JSON.stringify({ p_key: env.LIVE_KEY, p_source: SOURCE, p_rows: rows }) })),
  };
}

const worker = {
  async scheduled(_: unknown, env: Env): Promise<void> {
    const run = await runLive(deps(env));
    // Nhật ký chỉ ghi khi có trận, để đọc được độ trễ của nguồn: giờ có thay đổi so với giờ trên sân.
    if (run.asked) console.log(JSON.stringify(run));
  },
};
export default worker;
