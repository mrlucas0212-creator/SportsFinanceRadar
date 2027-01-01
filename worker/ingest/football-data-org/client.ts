import { ProviderBlocked } from "../api-football/client.ts";
import type { Fetched, NormalizedMatch, NormalizedScorer, NormalizedSquad } from "../types.ts";
import { teamsKnown, mapMatch, mapScorer, mapSquad, type FdoMatch, type FdoScorer, type FdoTeam } from "./map.ts";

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
  /** Chờ chừng ấy mili giây; kiểm thử thay bằng hàm không chờ. */
  sleep?: (ms: number) => Promise<void>;
  /** Số lần chờ rồi gọi lại khi quá hạn mức phút. Việc chạy mỗi phút đặt 0: lượt sau tự hỏi lại. */
  rate_waits?: number;
};

/** Quá hạn mức (429): chờ rồi gọi lại, nhiều nhất chừng này lần trong một lượt chạy. Hạn mức tính theo phút nên chờ một phút là đủ. */
export const MAX_RATE_WAITS = 3;
const RATE_WAIT_MS = 61_000;
/** Nguồn báo lỗi máy chủ thì đợi chừng này rồi hỏi lại một lần. */
const RETRY_MS = 5_000;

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

export function createFootballDataOrg({ api_key, acquire, fetch: doFetch = fetch, sleep = (ms) => new Promise((done) => setTimeout(done, ms)), rate_waits = MAX_RATE_WAITS }: FootballDataOrgOptions) {
  if (!api_key) throw new Error("Thiếu khoá football-data.org");
  let blocked: ProviderBlocked | null = null;
  let rateWaits = 0;

  async function call<K extends string, T>(endpoint: string, params: Record<string, string>, key: K): Promise<{ raw: unknown; items: T[] }> {
    if (blocked) throw blocked;
    await acquire();
    if (blocked) throw blocked;
    const ask = () => doFetch(`${BASE}/${endpoint}?${new URLSearchParams(params)}`, { headers: { "X-Auth-Token": api_key }, signal: AbortSignal.timeout(30_000) });
    let res = await ask();
    // Khoá còn dùng ở nơi khác (một lượt chạy tay, một lượt nạp trùng giờ) thì hạn mức phút có thể hết dù ta đã tự giãn.
    if (res.status === 429 && rateWaits < rate_waits) {
      rateWaits += 1;
      const hinted = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(hinted) && hinted > 0 ? Math.min(hinted * 1000 + 1000, RATE_WAIT_MS) : RATE_WAIT_MS);
      if (blocked) throw blocked;
      res = await ask();
    }
    // Máy chủ của nguồn lỗi thoáng qua: hỏi lại đúng một lần, vẫn tính vào hạn mức. Worker tỉ số (rate_waits = 0) thì đợi phút sau.
    if (res.status >= 500 && rate_waits > 0) {
      await sleep(RETRY_MS);
      await acquire();
      if (blocked) throw blocked;
      res = await ask();
    }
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
      return { endpoint, params: { season }, raw, data: items.filter(teamsKnown).map((x) => mapMatch(x)) };
    },
    /** Trận của nhiều giải từ ngày `from` tới trước ngày `to` (UTC), bằng một lời gọi. Nguồn không tính ngày `to` (hỏi thử 26/12/2026: xin 26 tới 27 chỉ được ngày 26). */
    async matchesBetween(competitions: readonly string[], from: string, to: string): Promise<Fetched<NormalizedMatch[]>> {
      const params = { competitions: competitions.join(","), dateFrom: from, dateTo: to };
      const { raw, items } = await call<"matches", FdoMatch>("matches", params, "matches");
      return { endpoint: "matches", params, raw, data: items.filter(teamsKnown).map((x) => mapMatch(x)) };
    },
    /** Danh sách ghi bàn của giải, nhiều nhất `limit` người. */
    async scorers(competition: string, season: string, limit = 100): Promise<Fetched<NormalizedScorer[]>> {
      const endpoint = `competitions/${encodeURIComponent(competition)}/scorers`;
      const params = { season, limit: String(limit) };
      const { raw, items } = await call<"scorers", FdoScorer>(endpoint, params, "scorers");
      return { endpoint, params, raw, data: items.flatMap((s) => mapScorer(s) ?? []) };
    },
    async squads(competition: string, season: string): Promise<Fetched<NormalizedSquad[]>> {
      const endpoint = `competitions/${encodeURIComponent(competition)}/teams`;
      const { raw, items } = await call<"teams", FdoTeam>(endpoint, { season }, "teams");
      return { endpoint, params: { season }, raw, data: items.map(mapSquad) };
    },
  };
}
