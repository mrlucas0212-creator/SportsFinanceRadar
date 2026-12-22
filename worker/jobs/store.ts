import { createClient } from "@supabase/supabase-js";
import type { FootballStore } from "./ingest-football.ts";
import type { FinanceIndicator, FinanceStore, JobStore } from "./ingest-finance.ts";

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`Supabase: ${what}: ${error.message}`);
}

/** Dùng khoá service_role nên chỉ chạy ở worker, không bao giờ ở web. */
const connect = (url: string, serviceKey: string) => createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

function jobStore(db: ReturnType<typeof connect>): JobStore {
  return {
    async startJob(job) {
      const { data, error } = await db.from("job_runs").insert({ job }).select("id").single();
      check("ghi job_runs", error);
      return Number(data!.id);
    },
    async finishJob(id, { records, error: failure }) {
      const { error } = await db
        .from("job_runs")
        .update({ status: failure === null ? "succeeded" : "failed", finished_at: new Date().toISOString(), records, error: failure })
        .eq("id", id);
      check("ghi job_runs", error);
    },
    async saveRaw(row) {
      const { error } = await db.from("raw_payloads").insert(row);
      check("ghi raw_payloads", error);
    },
  };
}

export function createFinanceStore(url: string, serviceKey: string): FinanceStore {
  const db = connect(url, serviceKey);
  return {
    ...jobStore(db),
    async indicators() {
      const { data, error } = await db.from("indicators").select("id,source_key,provider_key,frequency").order("id");
      check("đọc chỉ số", error);
      return data as FinanceIndicator[];
    },
    async lastPeriod(id) {
      const { data, error } = await db.from("observations").select("period").eq("indicator_id", id).order("period", { ascending: false }).limit(1);
      check("đọc kỳ mới nhất", error);
      return data?.[0] ? String(data[0].period) : null;
    },
    async ingest(source, key, rows) {
      const { data, error } = await db.rpc("ingest_observations", { p_source: source, p_key: key, p_rows: rows });
      check("ghi số liệu", error);
      return Number(data);
    },
  };
}

export function createFootballStore(url: string, serviceKey: string): FootballStore {
  const db = connect(url, serviceKey);
  return {
    ...jobStore(db),
    async lastSuccess(job) {
      const { data, error } = await db.from("job_runs").select("started_at").eq("job", job).eq("status", "succeeded").order("started_at", { ascending: false }).limit(1);
      check("đọc job_runs", error);
      return data?.[0] ? Date.parse(String(data[0].started_at)) : null;
    },
    async ingestSquad(source, seasonKey, squad) {
      const { data, error } = await db.rpc("ingest_squad", { p_source: source, p_season_key: seasonKey, p: squad });
      check(`ghi đội hình ${squad.team.name}`, error);
      return data as Awaited<ReturnType<FootballStore["ingestSquad"]>>;
    },
    async ingestMatches(source, rows) {
      const { data, error } = await db.rpc("ingest_matches", { p_source: source, p_rows: rows });
      check("ghi trận", error);
      return data as Awaited<ReturnType<FootballStore["ingestMatches"]>>;
    },
  };
}
