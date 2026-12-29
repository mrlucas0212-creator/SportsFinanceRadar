import { createHash } from "node:crypto";
import type { Json } from "../../packages/engine/core/result.ts";
import { slugify } from "../../packages/engine/core/slug.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import type { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import type { NormalizedMatch, NormalizedSquad } from "../ingest/types.ts";
import type { JobStore } from "./ingest-finance.ts";
import { COMPETITIONS, CUPS, MODELLED, type Competition } from "./competitions.ts";
export { COMPETITIONS, CUPS, MODELLED, type Competition };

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
/**
 * Nguồn đôi khi trả nhầm một trận đã xong về "chưa đá" trong một lượt (gặp 26/12/2026: Aston Villa – Leeds 2–0, năm tiếng sau giờ bóng lăn).
 * Trận đã quá giờ lâu mà nguồn nói chưa đá, hoặc vẫn đang đá, thì không mang tin gì mới: bỏ qua, giữ điều cơ sở dữ liệu đang có.
 * Đêm 26/12 nguồn trả nhầm thêm ba lần, mỗi lần 5 đến 12 trận. Ngưỡng: nguồn báo bóng lăn chậm nhất 15 phút; hiệp phụ và luân lưu xong trước ba tiếng.
 * Trận dời lịch có giờ mới ở tương lai nên không bị bỏ; trận thật sự chưa có kết quả vẫn bị báo ở phần kiểm dữ liệu.
 */
export const STALE_AFTER = { scheduled: 0.75 * HOUR, live: 3 * HOUR, halftime: 3 * HOUR } as const;
export const isStale = (m: Pick<NormalizedMatch, "status" | "kickoff_at">, now: number): boolean =>
  m.status in STALE_AFTER && now - Date.parse(m.kickoff_at) > STALE_AFTER[m.status as keyof typeof STALE_AFTER];
const BATCH = 100;
const RETRY_WAIT = 60_000;

const withSlugs = (s: NormalizedSquad): SquadRow => ({
  team: { ...s.team, slug: slugify(s.team.name) || `doi-${s.team.key}` },
  players: s.players.map((p) => ({ ...p, slug: slugify(p.name) || `cau-thu-${p.key}` })),
});

/** Giải nạp trận hỏng ở lượt này → lúc nạp được gần nhất (null: chưa lần nào). Việc khoá dự đoán đọc để không khoá bằng số cũ. */
export type Behind = ReadonlyMap<string, number | null>;

/** Nạp đội hình (nếu tới hạn) rồi tới trận: trận cần đội đã có. Trả danh sách lỗi để nơi gọi báo. */
export async function ingestFootball(deps: FootballDeps): Promise<{ failures: string[]; warnings: string[]; behind: Behind }> {
  const { store, provider, competitions = COMPETITIONS, sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)), now = Date.now, log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];
  const behind = new Map<string, number | null>();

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
    const matchesAt = await store.lastSuccess(`ingest-football:matches:${c.code}`);
    behind.set(c.code, matchesAt);
    await run("matches", c.code, matchesAt, async (job) => {
      const got = await twice(() => provider.matchesBySeason(c.code, c.season));
      if (got.data.length === 0) throw new Error("Nguồn không trả trận nào");
      let changed = 0;
      let queued = 0;
      const rows = got.data.filter((m) => !isStale(m, now()));
      if (rows.length < got.data.length) log(`Trận ${c.code}: bỏ qua ${got.data.length - rows.length} trận nguồn báo chưa xong dù đã quá giờ lâu`);
      for (let i = 0; i < rows.length; i += BATCH) {
        const r = await store.ingestMatches(provider.name, rows.slice(i, i + BATCH));
        changed += r.changed;
        queued += r.queued;
      }
      // Đã ghi hết: từ đây có lỗi (ví dụ một trận chờ duyệt vì đội lạ) thì số của giải vẫn là số mới.
      behind.delete(c.code);
      // Phản hồi thô nặng vài trăm KB; mỗi ngày giữ một bản, không giữ mọi lần đổi giờ.
      if (daily && changed > 0) await keepRaw(job, got);
      log(`Trận ${c.code}: ${got.data.length} trận, đổi ${changed}`);
      if (queued > 0) throw new Error(`${queued} trận chờ duyệt vì chưa biết đội`);
      return changed;
    });
  }
  return { failures, warnings, behind };
}
