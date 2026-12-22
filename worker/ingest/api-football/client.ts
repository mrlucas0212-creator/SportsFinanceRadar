import { createRateLimiter } from "../rate-limiter.ts";
import type { Fetched, FootballProvider } from "../types.ts";
import { mapEvents, mapLineups, mapMatch, type ApiFixture } from "./map.ts";

const BASE = "https://v3.football.api-sports.io";

/** Nhà cung cấp từ chối truy cập (khoá sai, tài khoản bị khoá, vượt hạn mức). Gọi tiếp chỉ làm nặng thêm. */
export class ProviderBlocked extends Error {}

export type ApiFootballOptions = {
  api_key: string;
  /** Hàm chờ tới lượt. Mọi lời gọi của một khoá phải dùng chung một hàm. */
  acquire: () => Promise<void>;
  fetch?: typeof fetch;
};

/** Gói Free cho 10 lần mỗi phút, 100 mỗi ngày. Chừa lại một phần để không chạm trần. */
export const FREE_PLAN = { per_minute: 6, per_day: 90 };

export const freePlanLimiter = (usedToday = 0) => createRateLimiter(FREE_PLAN, usedToday);

export function createApiFootball({ api_key, acquire, fetch: doFetch = fetch }: ApiFootballOptions): FootballProvider {
  if (!api_key) throw new Error("Thiếu khoá API-Football");
  let blocked: ProviderBlocked | null = null;

  async function call(endpoint: string, params: Record<string, string>): Promise<{ raw: unknown; items: ApiFixture[] }> {
    if (blocked) throw blocked;
    await acquire();
    // Lời gọi đã xếp hàng trước khi bị chặn cũng phải dừng.
    if (blocked) throw blocked;
    const res = await doFetch(`${BASE}/${endpoint}?${new URLSearchParams(params)}`, {
      headers: { "x-apisports-key": api_key },
      signal: AbortSignal.timeout(20_000),
    });
    if ([401, 403, 429].includes(res.status)) throw (blocked = new ProviderBlocked(`API-Football trả ${res.status}`));
    if (!res.ok) throw new Error(`API-Football trả ${res.status}`);
    const raw = (await res.json()) as { errors?: Record<string, string> | unknown[]; response?: ApiFixture[] };
    // API này trả 200 kể cả khi lỗi; lý do nằm trong `errors`.
    const errors = Object.entries(raw.errors ?? {});
    if (errors.length) {
      const message = errors.map(([k, v]) => `${k}: ${String(v)}`).join("; ");
      if (errors.some(([k]) => ["access", "token", "requests", "rateLimit"].includes(k))) throw (blocked = new ProviderBlocked(message));
      throw new Error(`API-Football từ chối: ${message}`);
    }
    if (!Array.isArray(raw.response)) throw new Error("API-Football trả về dữ liệu không đúng dạng");
    return { raw, items: raw.response };
  }

  const list = async (params: Record<string, string>) => {
    const { raw, items } = await call("fixtures", params);
    return { endpoint: "fixtures", params, raw, data: items.map(mapMatch) };
  };

  return {
    name: "api-football",
    matchesBySeason: (league, season) => list({ league, season }),
    matchesByDate: (date) => list({ date, timezone: "Asia/Ho_Chi_Minh" }),
    async matchDetail(id): Promise<Fetched<{ match: ReturnType<typeof mapMatch>; events: ReturnType<typeof mapEvents>; lineups: ReturnType<typeof mapLineups> }>> {
      const params = { id };
      const { raw, items } = await call("fixtures", params);
      const x = items[0];
      if (!x) throw new Error(`Không tìm thấy trận ${id}`);
      return { endpoint: "fixtures", params, raw, data: { match: mapMatch(x), events: mapEvents(x), lineups: mapLineups(x) } };
    },
  };
}
