import { createHash } from "node:crypto";
import type { Json } from "../../packages/engine/core/result.ts";
import { fetchFoundedRows, teamFounded, type TeamFounded } from "../ingest/wikidata/founded.ts";
import { fetchVenueRows, teamVenues, WIKIDATA, type TeamVenue } from "../ingest/wikidata/venues.ts";
import type { JobStore } from "./ingest-finance.ts";

export type VenueStore = JobStore & {
  lastSuccess(job: string): Promise<number | null>;
  /** null: cơ sở dữ liệu chưa có migration 0019. */
  ingestTeamVenue(venue: TeamVenue): Promise<"saved" | "unchanged" | "unknown" | null>;
  /** null: cơ sở dữ liệu chưa có migration 0022. */
  ingestTeamFounded(founded: TeamFounded): Promise<"saved" | "unchanged" | "unknown" | null>;
};

const JOB = "ingest-venues";
/** Sân đổi rất chậm: mỗi tuần hỏi Wikidata một lần. */
const EVERY = 7 * 24 * 3_600_000;

/** Nạp sân nhà từ Wikidata. Lỗi ở đây chỉ là cảnh báo: thiếu sân không làm hỏng phần còn lại của trang. */
export async function ingestVenues(deps: { store: VenueStore; fetch?: typeof fetch; now?: () => number; log?: (line: string) => void; force?: boolean }): Promise<{ warnings: string[] }> {
  const { store, now = Date.now, log = console.log } = deps;
  const last = await store.lastSuccess(JOB);
  if (!deps.force && last !== null && now() - last < EVERY) return { warnings: [] };
  const warnings: string[] = [];
  const job = await store.startJob(JOB);
  let records = 0;
  let failure: string | null = null;
  try {
    const got = await fetchVenueRows(deps.fetch);
    const { venues, unclear } = teamVenues(got.rows);
    const count = { saved: 0, unchanged: 0, unknown: 0 };
    let ready = true;
    for (const v of venues) {
      const r = await store.ingestTeamVenue(v);
      if (r === null) {
        ready = false;
        break;
      }
      count[r]++;
    }
    if (!ready) {
      log("Sân: cơ sở dữ liệu chưa có migration 0019, bỏ qua");
      // Chưa ghi được gì thì coi như chưa chạy, để lượt sau thử lại ngay khi có migration.
      failure = "chưa có migration 0019";
    } else {
      records = count.saved;
      if (count.saved > 0) await store.saveRaw({ provider: WIKIDATA, endpoint: "sparql/team-venues", job_run_id: job, body: got.raw as Json, params_hash: createHash("sha256").update(got.query).digest("hex") });
      log(`Sân: ${venues.length} đội có sân trên Wikidata, ghi mới hoặc đổi ${count.saved}${count.unknown > 0 ? `, ${count.unknown} đội chưa có trong cơ sở dữ liệu` : ""}`);
      if (unclear.length > 0) log(`Sân: Wikidata chưa rõ sân hiện tại của ${unclear.join(", ")}`);
    }
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    warnings.push(`${JOB}: ${failure}`);
  }
  await store.finishJob(job, { records, error: failure });
  return { warnings };
}

const FOUNDED_JOB = "ingest-founded";
/** Năm thành lập gần như không đổi: mỗi tháng hỏi Wikidata một lần, đủ để nhận đội mới lên hạng và chỗ Wikidata sửa. */
const FOUNDED_EVERY = 30 * 24 * 3_600_000;

/** Nạp năm thành lập từ Wikidata. Cùng nguyên tắc với sân: lỗi chỉ là cảnh báo. */
export async function ingestFounded(deps: { store: VenueStore; fetch?: typeof fetch; now?: () => number; log?: (line: string) => void; force?: boolean }): Promise<{ warnings: string[] }> {
  const { store, now = Date.now, log = console.log } = deps;
  const last = await store.lastSuccess(FOUNDED_JOB);
  if (!deps.force && last !== null && now() - last < FOUNDED_EVERY) return { warnings: [] };
  const warnings: string[] = [];
  const job = await store.startJob(FOUNDED_JOB);
  let records = 0;
  let failure: string | null = null;
  try {
    const got = await fetchFoundedRows(deps.fetch);
    const { founded, missing } = teamFounded(got.rows);
    let saved = 0;
    for (const f of founded) {
      const r = await store.ingestTeamFounded(f);
      if (r === null) {
        failure = "chưa có migration 0022";
        break;
      }
      if (r === "saved") saved++;
    }
    if (failure) log("Năm thành lập: cơ sở dữ liệu chưa có migration 0022, bỏ qua");
    else {
      records = saved;
      if (saved > 0) await store.saveRaw({ provider: WIKIDATA, endpoint: "sparql/team-founded", job_run_id: job, body: got.raw as Json, params_hash: createHash("sha256").update(got.query).digest("hex") });
      log(`Năm thành lập: ${founded.length} đội có trên Wikidata, ghi mới hoặc đổi ${saved}${missing.length > 0 ? `; chưa có: ${missing.join(", ")}` : ""}`);
    }
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    warnings.push(`${FOUNDED_JOB}: ${failure}`);
  }
  await store.finishJob(job, { records, error: failure });
  return { warnings };
}
