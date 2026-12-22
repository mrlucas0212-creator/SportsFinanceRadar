import { ProviderBlocked } from "../api-football/client.ts";
import type { Fetched, NormalizedMatch, NormalizedSquad } from "../types.ts";
import { mapMatch, mapSquad, type FdoMatch, type FdoTeam } from "./map.ts";

const BASE = "https://api.football-data.org/v4";

/**
 * Gói miễn phí: 10 lần mỗi phút, tỉ số trễ, 12 giải. Chừa lại một phần; trần ngày là tự đặt.
 * Điều khoản (1/6/2018): phải ghi "Football data provided by the Football-Data.org API"; một khoá cho một trang;
 * không dùng huy hiệu đội khi chưa xin chủ sở hữu; ngừng dùng dịch vụ thì gỡ dữ liệu.
 */
export const FREE_PLAN = { per_minute: 8, per_day: 200 };

export type FootballDataOrgOptions = {
  api_key: string;
  /** Hàm chờ tới lượt. Mọi lời gọi của một khoá phải dùng chung một hàm. */
  acquire: () => Promise<void>;
  fetch?: typeof fetch;
};

/**
 * Trong một lượt chạy, mỗi (giải, mùa) chỉ hỏi nguồn một lần: ba việc (khoá dự đoán, dự báo mùa, xác suất tính lại)
 * cùng cần các mùa trước, vốn không đổi. Lời gọi hỏng thì không giữ, để lần sau thử lại.
 */
export function rememberSeasons<P extends { matchesBySeason(competition: string, season: string): Promise<unknown> }>(provider: P): P {
  const seen = new Map<string, Promise<unknown>>();
  return {
    ...provider,
    matchesBySeason(competition: string, season: string) {
      const key = `${competition}:${season}`;
      let got = seen.get(key);
      if (!got) {
        got = provider.matchesBySeason(competition, season);
        seen.set(key, got);
        got.catch(() => seen.delete(key));
      }
      return got;
    },
  } as P;
}

export function createFootballDataOrg({ api_key, acquire, fetch: doFetch = fetch }: FootballDataOrgOptions) {
  if (!api_key) throw new Error("Thiếu khoá football-data.org");
  let blocked: ProviderBlocked | null = null;

  async function call<K extends string, T>(endpoint: string, params: Record<string, string>, key: K): Promise<{ raw: unknown; items: T[] }> {
    if (blocked) throw blocked;
    await acquire();
    if (blocked) throw blocked;
    const res = await doFetch(`${BASE}/${endpoint}?${new URLSearchParams(params)}`, { headers: { "X-Auth-Token": api_key }, signal: AbortSignal.timeout(30_000) });
    if ([401, 403, 429].includes(res.status)) throw (blocked = new ProviderBlocked(`football-data.org trả ${res.status}`));
    if (!res.ok) throw new Error(`football-data.org trả ${res.status}`);
    const raw = (await res.json()) as Record<K, unknown>;
    const items = raw[key];
    if (!Array.isArray(items)) throw new Error("football-data.org trả về dữ liệu không đúng dạng");
    return { raw, items: items as T[] };
  }

  return {
    name: "football-data-org" as const,
    /** `competition` là mã giải của nguồn, ví dụ "PL"; `season` là năm bắt đầu mùa. */
    async matchesBySeason(competition: string, season: string): Promise<Fetched<NormalizedMatch[]>> {
      const endpoint = `competitions/${encodeURIComponent(competition)}/matches`;
      const { raw, items } = await call<"matches", FdoMatch>(endpoint, { season }, "matches");
      return { endpoint, params: { season }, raw, data: items.map(mapMatch) };
    },
    async squads(competition: string, season: string): Promise<Fetched<NormalizedSquad[]>> {
      const endpoint = `competitions/${encodeURIComponent(competition)}/teams`;
      const { raw, items } = await call<"teams", FdoTeam>(endpoint, { season }, "teams");
      return { endpoint, params: { season }, raw, data: items.map(mapSquad) };
    },
  };
}
