import { createHash } from "node:crypto";
import type { Json } from "../../packages/engine/core/result.ts";
import { slugify } from "../../packages/engine/core/slug.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import type { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import type { NormalizedMatch, NormalizedSquad } from "../ingest/types.ts";
import type { JobStore } from "./ingest-finance.ts";

/** Mùa đang theo dõi. `key` là khoá mùa trong provider_ids; mùa mới cần khai báo bằng migration trước. */
/** `history`: các mùa trước dùng để khởi động Radar Index. `zone`: múi giờ nơi đá, để biết trận rơi vào ngày nào. */
/** `key` = "<mã giải của nguồn>:<năm bắt đầu mùa>". Giải chưa được khai báo trong cơ sở dữ liệu thì cả lượt chạy bỏ qua nó (xem `declared`). */
/** `shared_with`: giải cúp liên giải; Radar Index tính chung một bảng với các giải này (xem `rateTogether`). Chỉ khoá dự đoán của mô hình, và chỉ khi mô hình bản chính có kết quả kiểm lại cho cúp. */
/** `ingest_only`: chỉ nạp lịch, kết quả, đội hình. Không khoá dự đoán, không mô phỏng: dùng cho giải mô hình chưa được kiểm. Trang chỉ hiện giải nào có trong `LEAGUES` (web), và chỉ lớp Số liệu. */
export type Competition = { code: string; season: string; key: string; history: readonly string[]; zone: string; ingest_only?: boolean; shared_with?: readonly string[] };
const HISTORY = ["2023", "2024", "2025"] as const;
export const COMPETITIONS: readonly Competition[] = [
  { code: "PL", season: "2026", key: "2021:2026", history: HISTORY, zone: "Europe/London" },
  { code: "PD", season: "2026", key: "2014:2026", history: HISTORY, zone: "Europe/Madrid" },
  { code: "SA", season: "2026", key: "2019:2026", history: HISTORY, zone: "Europe/Rome" },
  { code: "BL1", season: "2026", key: "2002:2026", history: HISTORY, zone: "Europe/Berlin" },
  { code: "FL1", season: "2026", key: "2015:2026", history: HISTORY, zone: "Europe/Paris" },
  { code: "CL", season: "2026", key: "2001:2026", history: HISTORY, zone: "Europe/Paris", ingest_only: true, shared_with: ["PL", "PD", "SA", "BL1", "FL1"] },
  // Bốn giải chỉ số liệu (migration 0035): trang hiện bảng, lịch, kết quả; mô hình chưa được kiểm cho các giải này nên không khoá dự đoán, không mô phỏng.
  { code: "ELC", season: "2026", key: "2016:2026", history: [], zone: "Europe/London", ingest_only: true },
  { code: "DED", season: "2026", key: "2003:2026", history: [], zone: "Europe/Amsterdam", ingest_only: true },
  { code: "PPL", season: "2026", key: "2017:2026", history: [], zone: "Europe/Lisbon", ingest_only: true },
  { code: "BSA", season: "2026", key: "2013:2026", history: [], zone: "America/Sao_Paulo", ingest_only: true },
];

/** Các giải đi qua mô hình: mặc định của việc khoá dự đoán, mô phỏng mùa và tính lại xác suất. */
export const MODELLED: readonly Competition[] = COMPETITIONS.filter((c) => !c.ingest_only);

/** Các giải cúp liên giải: chỉ đi qua việc khoá dự đoán của mô hình. */
export const CUPS: readonly Competition[] = COMPETITIONS.filter((c) => c.shared_with);

/** Các giải đã có mùa trong cơ sở dữ liệu. Giải còn lại chờ migration, không phải lỗi. */
export async function declared(store: { seasonId(source: string, seasonKey: string): Promise<number | null> }, source: string, all: readonly Competition[] = COMPETITIONS): Promise<{ ready: Competition[]; waiting: Competition[] }> {
  const ids = await Promise.all(all.map((c) => store.seasonId(source, c.key)));
  return { ready: all.filter((_, k) => ids[k] !== null), waiting: all.filter((_, k) => ids[k] === null) };
}

type SquadRow = { team: NormalizedSquad["team"] & { slug: string }; players: (NormalizedSquad["players"][number] & { slug: string })[] };
export type FootballStore = JobStore & {
  /** Lúc bắt đầu của lần chạy thành công gần nhất, tính bằng mili giây. */
  lastSuccess(job: string): Promise<number | null>;
  ingestSquad(source: string, seasonKey: string, squad: SquadRow): Promise<{ queued: boolean; added: number; changed: number; left: number; skipped: number }>;
  /** Ghi mã ba chữ của đội. null: cơ sở dữ liệu chưa có migration 0024. */
  ingestTeamCode?(source: string, teamKey: string, code: string): Promise<string | null>;
  /** Ghi đường dẫn huy hiệu của đội. null: cơ sở dữ liệu chưa có migration 0034. */
  ingestTeamCrest?(source: string, teamKey: string, url: string): Promise<string | null>;
  ingestMatches(source: string, rows: NormalizedMatch[]): Promise<{ queued: number; changed: number }>;
};

export type FootballDeps = {
  store: FootballStore;
  provider: ReturnType<typeof createFootballDataOrg>;
  competitions?: readonly Competition[];
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
};

const HOUR = 3_600_000;
/** Đội hình đổi chậm: mỗi ngày một lần là đủ. */
const SQUAD_EVERY = 20 * HOUR;
/** Lần thành công gần nhất còn trong hạn này thì một lần hụt chỉ là cảnh báo. */
const TOLERATE = { squads: 72 * HOUR, matches: 24 * HOUR };
const BATCH = 100;
const RETRY_WAIT = 60_000;

const withSlugs = (s: NormalizedSquad): SquadRow => ({
  team: { ...s.team, slug: slugify(s.team.name) || `doi-${s.team.key}` },
  players: s.players.map((p) => ({ ...p, slug: slugify(p.name) || `cau-thu-${p.key}` })),
});

/** Nạp đội hình (nếu tới hạn) rồi tới trận: trận cần đội đã có. Trả danh sách lỗi để nơi gọi báo. */
export async function ingestFootball(deps: FootballDeps): Promise<{ failures: string[]; warnings: string[] }> {
  const { store, provider, competitions = COMPETITIONS, sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)), now = Date.now, log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];

  // Thử lại đúng một lần; bị nguồn từ chối thì thôi ngay.
  const twice = async <T>(get: () => Promise<T>): Promise<T> => {
    try {
      return await get();
    } catch (error) {
      if (error instanceof ProviderBlocked) throw error;
      log(`${String(error)}; thử lại sau ${RETRY_WAIT / 1000} giây`);
      await sleep(RETRY_WAIT);
      return get();
    }
  };

  const run = async (kind: keyof typeof TOLERATE, code: string, last: number | null, work: (job: number) => Promise<number>) => {
    const name = `ingest-football:${kind}:${code}`;
    const job = await store.startJob(name);
    let records = 0;
    let failure: string | null = null;
    try {
      records = await work(job);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      (last !== null && now() - last <= TOLERATE[kind] ? warnings : failures).push(`${name}: ${failure}`);
    }
    await store.finishJob(job, { records, error: failure });
  };
  const keepRaw = (job: number, got: { endpoint: string; params: Record<string, string>; raw: unknown }) =>
    store.saveRaw({
      provider: provider.name, endpoint: got.endpoint, job_run_id: job, body: got.raw as Json,
      params_hash: createHash("sha256").update(new URLSearchParams(got.params).toString()).digest("hex"),
    });

  for (const c of competitions) {
    const squadsAt = await store.lastSuccess(`ingest-football:squads:${c.code}`);
    const daily = squadsAt === null || now() - squadsAt >= SQUAD_EVERY;
    if (daily) {
      await run("squads", c.code, squadsAt, async (job) => {
        const got = await twice(() => provider.squads(c.code, c.season));
        if (got.data.length === 0) throw new Error("Nguồn không trả đội nào");
        const sum = { added: 0, changed: 0, left: 0, skipped: 0 };
        let codes = true;
        let crests = true;
        for (const squad of got.data) {
          const r = await store.ingestSquad(provider.name, c.key, withSlugs(squad));
          for (const k of ["added", "changed", "left", "skipped"] as const) sum[k] += r[k];
          // Mã ba chữ chỉ để làm nhãn: chưa có migration thì thôi, không hỏi lại cho các đội sau.
          if (codes && squad.team.code && store.ingestTeamCode && (await store.ingestTeamCode(provider.name, squad.team.key, squad.team.code)) === null) codes = false;
          if (crests && squad.team.crest && store.ingestTeamCrest && (await store.ingestTeamCrest(provider.name, squad.team.key, squad.team.crest)) === null) crests = false;
        }
        const records = sum.added + sum.changed + sum.left;
        if (records > 0) await keepRaw(job, got);
        log(`Đội hình ${c.code}: ${got.data.length} đội, thêm ${sum.added}, đổi ${sum.changed}, rời ${sum.left}`);
        return records;
      });
    }
    await run("matches", c.code, await store.lastSuccess(`ingest-football:matches:${c.code}`), async (job) => {
      const got = await twice(() => provider.matchesBySeason(c.code, c.season));
      if (got.data.length === 0) throw new Error("Nguồn không trả trận nào");
      let changed = 0;
      let queued = 0;
      for (let i = 0; i < got.data.length; i += BATCH) {
        const r = await store.ingestMatches(provider.name, got.data.slice(i, i + BATCH));
        changed += r.changed;
        queued += r.queued;
      }
      // Phản hồi thô nặng vài trăm KB; mỗi ngày giữ một bản, không giữ mọi lần đổi giờ.
      if (daily && changed > 0) await keepRaw(job, got);
      log(`Trận ${c.code}: ${got.data.length} trận, đổi ${changed}`);
      if (queued > 0) throw new Error(`${queued} trận chờ duyệt vì chưa biết đội`);
      return changed;
    });
  }
  return { failures, warnings };
}
