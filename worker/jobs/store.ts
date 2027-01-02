import type { Settled } from "./settle-fast.ts";
import type { FedStore } from "./fed-questions.ts";
import type { InflationStore } from "./inflation-questions.ts";
import type { Finding, ScoredAt } from "../../lib/data-checks.ts";
import type { ExpectStore } from "./expectations.ts";
import { createClient } from "@supabase/supabase-js";
import type { FootballStore } from "./ingest-football.ts";
import type { FinanceIndicator, FinanceStore, JobStore } from "./ingest-finance.ts";
import type { ForecastStore } from "./forecast-season.ts";
import type { ResolveStore } from "./resolve-questions.ts";
import type { DbMatch, PredictStore } from "./predict-matches.ts";
import type { Json } from "../../packages/engine/core/result.ts";

import type { VenueStore } from "./ingest-venues.ts";
import type { ScorerStore } from "./ingest-scorers.ts";
import type { PastStore } from "./ingest-past.ts";
import type { SharedStore } from "./shared-index.ts";
import type { ThresholdStore } from "./threshold-questions.ts";
import type { StorageReport } from "./storage.ts";
import type { SurpriseRow } from "./surprises.ts";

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
    async firstPeriod(id) {
      const { data, error } = await db.from("observations").select("period").eq("indicator_id", id).order("period").limit(1);
      check("đọc kỳ đầu tiên", error);
      return data?.[0] ? String(data[0].period) : null;
    },
    async ingest(source, key, rows) {
      const { data, error } = await db.rpc("ingest_observations", { p_source: source, p_key: key, p_rows: rows });
      check("ghi số liệu", error);
      return Number(data);
    },
  };
}

/** Câu hỏi ngưỡng tài chính. Mọi lần ghi đi qua hàm của migration 0051. */
export function createThresholdStore(url: string, serviceKey: string): ThresholdStore {
  const db = connect(url, serviceKey);
  return {
    async primaryModel(engine) {
      const { data, error } = await db.from("model_versions").select("id,params").eq("engine", engine).eq("status", "primary").maybeSingle();
      check("đọc phiên bản mô hình", error);
      return data ? { id: Number(data.id), params: data.params as Json } : null;
    },
    async indicatorId(source, key) {
      const { data, error } = await db.from("indicators").select("id").eq("source_key", source).eq("provider_key", key).maybeSingle();
      check("đọc chỉ số", error);
      return data ? Number(data.id) : null;
    },
    async observed(id) {
      // Máy chủ trả tối đa 1.000 dòng một lần; đi theo kỳ, không theo số thứ tự, để số mới chen vào giữa chừng không làm lệch trang.
      const out: { period: string; value: number }[] = [];
      for (;;) {
        const { data, error } = await db.from("current_observations").select("period,value").eq("indicator_id", id).gt("period", out.at(-1)?.period ?? "0001-01-01").order("period").limit(1000);
        check("đọc số liệu", error);
        out.push(...(data ?? []).map((r) => ({ period: String(r.period), value: Number(r.value) })));
        if ((data ?? []).length < 1000) return out;
      }
    },
    async openThresholds(id) {
      const { data, error } = await db.from("questions").select("id,closes_at,question_outcomes(threshold)").eq("indicator_id", id).eq("kind", "threshold").eq("status", "open").order("closes_at");
      check("đọc câu hỏi ngưỡng", error);
      return (data ?? []).map((r) => ({ id: Number(r.id), closes_on: new Date(String(r.closes_at)).toISOString().slice(0, 10), thresholds: r.question_outcomes.map((o) => Number(o.threshold)).sort((a, b) => a - b) }));
    },
    async resolveThreshold(id) {
      const { data, error } = await db.rpc("resolve_threshold_question", { p_question_id: id });
      check("đóng câu hỏi ngưỡng", error);
      return data === true;
    },
    async recordThreshold(id, version, period, rows) {
      const { data, error } = await db.rpc("record_threshold_probabilities", { p_question_id: id, p_model_version_id: version, p_period: period, p_rows: rows });
      check("ghi xác suất ngưỡng", error);
      return Number(data);
    },
    async openThreshold(question) {
      const { data, error } = await db.rpc("open_threshold_question", { p: question });
      check("mở câu hỏi ngưỡng", error);
      return data === null ? null : Number(data);
    },
  };
}

/** Câu hỏi cuộc họp Fed. Mọi lần ghi đi qua hàm của migration 0055. */
export function createFedStore(url: string, serviceKey: string): FedStore {
  const db = connect(url, serviceKey);
  return {
    primaryModel: createThresholdStore(url, serviceKey).primaryModel,
    async settle() {
      const { data, error } = await db.rpc("settle_fed_meetings");
      check("chốt cuộc họp Fed", error);
      return Number(data);
    },
    async recordYields() {
      const { data, error } = await db.rpc("record_fed_yields");
      check("ghi lợi suất sau cuộc họp Fed", error);
      return Number(data);
    },
    async meetings() {
      const { data, error } = await db.from("fed_meetings").select("meeting,upper,question_id,bill_yield").order("meeting").limit(1000);
      check("đọc lịch họp Fed", error);
      return (data ?? []).map((r) => ({ meeting: String(r.meeting), upper: r.upper === null ? null : Number(r.upper), question_id: r.question_id === null ? null : Number(r.question_id), bill_yield: r.bill_yield === null ? null : Number(r.bill_yield) }));
    },
    async latestTarget() {
      const { data: found, error: e } = await db.from("indicators").select("id").eq("source_key", "nyfed").eq("provider_key", "effr-target").maybeSingle();
      check("đọc chỉ số mức mục tiêu", e);
      if (!found) return null;
      const { data, error } = await db.from("current_observations").select("period,value").eq("indicator_id", found.id).order("period", { ascending: false }).limit(1).maybeSingle();
      check("đọc mức mục tiêu", error);
      return data ? { period: String(data.period), value: Number(data.value) } : null;
    },
    async open(question) {
      const { data, error } = await db.rpc("open_fed_question", { p: question });
      check("mở câu hỏi cuộc họp Fed", error);
      return data === null ? null : Number(data);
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
    async ingestTeamCode(source, teamKey, code) {
      const { data, error } = await db.rpc("ingest_team_code", { p_source: source, p_team_key: teamKey, p_code: code });
      if (error?.code === "PGRST202") return null;
      check(`ghi mã đội ${teamKey}`, error);
      return String(data);
    },
    async ingestTeamCrest(source, teamKey, url) {
      const { data, error } = await db.rpc("ingest_team_crest", { p_source: source, p_team_key: teamKey, p_url: url });
      if (error?.code === "PGRST202") return null;
      check(`ghi huy hiệu đội ${teamKey}`, error);
      return String(data);
    },
    async ingestMatches(source, rows) {
      const { data, error } = await db.rpc("ingest_matches", { p_source: source, p_rows: rows });
      check("ghi trận", error);
      return data as Awaited<ReturnType<FootballStore["ingestMatches"]>>;
    },
  };
}

export function createPredictStore(url: string, serviceKey: string): PredictStore & ForecastStore & ResolveStore & ExpectStore & SharedStore & VenueStore & ScorerStore & PastStore & { settleFast(): Promise<Settled | null>; scorePredictions(): Promise<number>; maintainStorage(): Promise<StorageReport | null>; surprises(): Promise<SurpriseRow[] | null>; shadowReport(): Promise<{ shadow_version: string; matches: number; brier_primary: number; brier_shadow: number; shadow_better_by: number; standard_error: number | null }[] | null>; scoredAt(seasonId: number): Promise<ScoredAt[]>; recordIssues(seasonId: number, findings: Finding[]): Promise<{ opened: number; closed: number } | null> } {
  const db = connect(url, serviceKey);
  return {
    ...jobStore(db),
    async seasonId(source, seasonKey) {
      const { data, error } = await db.from("provider_ids").select("entity_id").eq("provider", source).eq("entity_type", "season").eq("provider_key", seasonKey).maybeSingle();
      check("đọc mùa", error);
      return data ? Number(data.entity_id) : null;
    },
    async matches(seasonId) {
      const read = (cols: string) => db.from("matches").select(cols).eq("season_id", seasonId).order("kickoff_at").order("id").limit(1000);
      const cols = "id,round,kickoff_at,status,home_team_id,away_team_id,home_score,away_score,extra";
      let { data, error } = await read(`${cols},kickoff_confirmed`);
      // Trước migration 0017 chưa có cột này: đọc như cũ, mọi trận coi như đã chốt giờ.
      if (error?.code === "42703") ({ data, error } = await read(cols)); // thứ tự cố định: mã băm và hạt giống của mô phỏng phụ thuộc vào nó
      check("đọc trận", error);
      return (data as unknown as DbMatch[]).map((m) => ({ ...m, kickoff_confirmed: m.kickoff_confirmed ?? true }));
    },
    async teamKeys(source) {
      const { data, error } = await db.from("provider_ids").select("provider_key,entity_id").eq("provider", source).eq("entity_type", "team").limit(1000);
      check("đọc mã đội", error);
      return new Map(data!.map((r) => [String(r.provider_key), Number(r.entity_id)]));
    },
    async locked(matchIds) {
      const { data, error } = await db.from("predictions").select("match_id,source,model_version_id,kickoff_at").in("match_id", matchIds);
      check("đọc dự đoán", error);
      return (data ?? []).map((r) => ({ match_id: Number(r.match_id), source: String(r.source), model_version_id: r.model_version_id === null ? null : Number(r.model_version_id), kickoff_at: String(r.kickoff_at) }));
    },
    async scoredAt(seasonId: number): Promise<ScoredAt[]> {
      // Một dự đoán có thể được chấm lại (0063): chỉ bản chấm mới nhất mới là điều trang đang công bố.
      const latest = new Map<number, ScoredAt>();
      for (let from = 0, cols = "prediction_id,revision,home_score,away_score"; ; from += 1000) {
        const read = (c: string) => db.from("prediction_scores").select(`${c},prediction:predictions!inner(match_id,match:matches!inner(season_id))`)
          .eq("prediction.match.season_id", seasonId).order("prediction_id").order(c.includes("revision") ? "revision" : "prediction_id").range(from, from + 999)
          .overrideTypes<{ prediction_id: number; home_score: number; away_score: number; prediction: { match_id: number } }[], { merge: false }>();
        let { data, error } = await read(cols);
        if (error?.code === "42703") ({ data, error } = await read((cols = "prediction_id,home_score,away_score"))); // trước 0063 chưa có cột revision
        if (error && (error.code === "PGRST205" || error.code === "42P01")) return [];
        check("đọc tỉ số lúc chấm", error);
        for (const r of data ?? []) latest.set(Number(r.prediction_id), { match_id: Number(r.prediction.match_id), home_score: Number(r.home_score), away_score: Number(r.away_score) });
        if ((data ?? []).length < 1000) return [...latest.values()];
      }
    },
    /** Đối chiếu kết quả kiểm với sổ vấn đề; `null` khi cơ sở dữ liệu chưa có migration 0041. */
    async recordIssues(seasonId: number, findings: Finding[]): Promise<{ opened: number; closed: number } | null> {
      const { data, error } = await db.rpc("record_data_issues", { p_season_id: seasonId, p_findings: findings });
      if (error && (error.code === "PGRST202" || error.code === "42883")) return null;
      check("ghi sổ vấn đề dữ liệu", error);
      return data as { opened: number; closed: number };
    },
    /** Bảng so bản bóng với bản chính; `null` khi cơ sở dữ liệu chưa có migration 0040. */
    async shadowReport(): Promise<{ shadow_version: string; matches: number; brier_primary: number; brier_shadow: number; shadow_better_by: number; standard_error: number | null }[] | null> {
      const { data, error } = await db.from("shadow_comparison").select("*");
      if (error && (error.code === "PGRST205" || error.code === "42P01")) return null;
      check("đọc bảng so bản bóng", error);
      return (data ?? []).map((r) => ({ shadow_version: String(r.shadow_version), matches: Number(r.matches), brier_primary: Number(r.brier_primary), brier_shadow: Number(r.brier_shadow), shadow_better_by: Number(r.shadow_better_by), standard_error: r.standard_error === null ? null : Number(r.standard_error) }));
    },
    async surprises(): Promise<SurpriseRow[] | null> {
      const { data, error } = await db.from("prediction_surprises").select("*");
      if (error && (error.code === "PGRST205" || error.code === "42P01")) return null;
      check("đọc sổ sai số", error);
      return (data ?? []).map((r) => ({ source: String(r.source), matches: Number(r.matches), calls: Number(r.calls), expected: Number(r.expected), variance: Number(r.variance), happened: Number(r.happened) }));
    },
    async shadowModels(engine) {
      const { data, error } = await db.from("model_versions").select("id,version,params").eq("engine", engine).eq("status", "shadow").order("id");
      check("đọc phiên bản chạy bóng", error);
      return (data ?? []).map((r) => ({ id: Number(r.id), version: String(r.version), params: r.params as Json }));
    },
    async primaryModel(engine) {
      const { data, error } = await db.from("model_versions").select("id,version,params,backtest").eq("engine", engine).eq("status", "primary").maybeSingle();
      check("đọc phiên bản mô hình", error);
      return data ? { id: Number(data.id), version: String(data.version), params: data.params as Json, backtest: (data.backtest ?? undefined) as Json | undefined } : null;
    },
    async squads(seasonId) {
      const { data, error } = await db
        .from("season_squads")
        .select("team_id,player:players!inner(slug,full_name,birth_date)")
        .eq("season_id", seasonId)
        .eq("is_current", true)
        .not("player.birth_date", "is", null)
        .limit(1000)
        .overrideTypes<{ team_id: number; player: { slug: string; full_name: string; birth_date: string } }[], { merge: false }>();
      check("đọc đội hình", error);
      return data!.map((r) => ({ team_id: r.team_id, slug: r.player.slug, name: r.player.full_name, born: r.player.birth_date }));
    },
    async lastSuccess(job) {
      const { data, error } = await db.from("job_runs").select("started_at").eq("job", job).eq("status", "succeeded").order("started_at", { ascending: false }).limit(1);
      check("đọc job_runs", error);
      return data?.[0] ? Date.parse(String(data[0].started_at)) : null;
    },
    async ingestTeamVenue(venue) {
      const { data, error } = await db.rpc("ingest_team_venue", { p: venue });
      if (error?.code === "PGRST202") return null;
      check(`ghi sân ${venue.name}`, error);
      return data as "saved" | "unchanged" | "unknown";
    },
    async ingestScorers(source, seasonKey, rows) {
      const { data, error } = await db.rpc("ingest_scorers", { p_source: source, p_season_key: seasonKey, p_rows: rows });
      if (error?.code === "PGRST202") return null;
      check(`ghi danh sách ghi bàn ${seasonKey}`, error);
      return data as { added: number; unchanged: number; skipped: number };
    },
    async ingestPastResults(source, seasonKey, rows) {
      const { data, error } = await db.rpc("ingest_past_results", { p_source: source, p_season_key: seasonKey, p_rows: rows });
      if (error?.code === "PGRST202") return null;
      check(`ghi kết quả mùa trước ${seasonKey}`, error);
      return data as { added: number; unchanged: number; skipped: number };
    },
    async ingestPastScorers(source, seasonKey, year, rows) {
      const { data, error } = await db.rpc("ingest_past_scorers", { p_source: source, p_season_key: seasonKey, p_year: year, p_rows: rows });
      if (error?.code === "PGRST202") return null;
      check(`ghi số bàn mùa ${year} của ${seasonKey}`, error);
      return data as { added: number; unchanged: number; skipped: number };
    },
    async ingestTeamFounded(founded) {
      const { data, error } = await db.rpc("ingest_team_founded", { p: founded });
      if (error?.code === "PGRST202") return null;
      check(`ghi năm thành lập ${founded.team_slug}`, error);
      return data as "saved" | "unchanged" | "unknown";
    },
    async maintainStorage() {
      const { data, error } = await db.rpc("maintain_storage");
      // Trước migration 0018 chưa có hàm này: bỏ qua, không báo lỗi.
      if (error?.code === "PGRST202") return null;
      check("dọn dữ liệu thô", error);
      return data as StorageReport;
    },
    async settleFast() {
      const { data, error } = await db.rpc("settle_fast");
      // Trước migration 0076 chưa có hàm này.
      if (error?.code === "PGRST202") return null;
      check("chốt tạm theo nguồn nhanh", error);
      return data as Settled;
    },
    async scorePredictions() {
      const { data, error } = await db.rpc("score_predictions");
      check("chấm điểm dự đoán", error);
      return Number(data);
    },
    async rules(seasonId) {
      const { data, error } = await db.from("seasons").select("rules").eq("id", seasonId).single();
      check("đọc luật giải", error);
      return data!.rules as Json;
    },
    async runs(seasonId, modelVersionId) {
      const { data, error } = await db.from("simulation_runs").select("as_of,inputs_hash").eq("season_id", seasonId).eq("model_version_id", modelVersionId).order("as_of", { ascending: false }).limit(1000);
      check("đọc các lần mô phỏng", error);
      return (data ?? []).map((r) => ({ as_of: String(r.as_of), inputs_hash: String(r.inputs_hash) }));
    },
    async stakeMatches(seasonId, modelVersionId, inputsHash) {
      const run = await db.from("simulation_runs").select("id").eq("season_id", seasonId).eq("model_version_id", modelVersionId).eq("inputs_hash", inputsHash).order("as_of", { ascending: false }).limit(1);
      check("đọc lần mô phỏng", run.error);
      if (!run.data?.[0]) return [];
      const { data, error } = await db.from("match_stakes").select("match_id").eq("simulation_run_id", run.data[0].id).limit(1000);
      check("đọc độ quan trọng", error);
      return [...new Set((data ?? []).map((r) => Number(r.match_id)))];
    },
    async recordStakes(seasonId, modelVersionId, inputsHash, rows) {
      const { error } = await db.rpc("record_match_stakes", { p_season_id: seasonId, p_model_version_id: modelVersionId, p_inputs_hash: inputsHash, p_rows: rows });
      check("ghi độ quan trọng", error);
    },
    async expected(modelVersionId, matchIds) {
      if (matchIds.length === 0) return [];
      const { data, error } = await db.from("match_expectations").select("match_id").eq("model_version_id", modelVersionId).in("match_id", matchIds).limit(1000);
      check("đọc xác suất tính lại", error);
      return (data ?? []).map((r) => Number(r.match_id));
    },
    async recordExpectations(modelVersionId, rows) {
      const { error } = await db.rpc("record_match_expectations", { p_model_version_id: modelVersionId, p_rows: rows });
      check("ghi xác suất tính lại", error);
    },
    async hasSummary(seasonId, modelVersionId, inputsHash) {
      const run = await db.from("simulation_runs").select("id").eq("season_id", seasonId).eq("model_version_id", modelVersionId).eq("inputs_hash", inputsHash).order("as_of", { ascending: false }).limit(1);
      check("đọc lần mô phỏng", run.error);
      if (!run.data?.[0]) return false;
      const { data, error } = await db.from("simulation_summaries").select("simulation_run_id").eq("simulation_run_id", run.data[0].id).limit(1);
      check("đọc tóm tắt mô phỏng", error);
      return (data ?? []).length > 0;
    },
    async recordSummary(seasonId, modelVersionId, inputsHash, summary) {
      const { error } = await db.rpc("record_simulation_summary", { p_season_id: seasonId, p_model_version_id: modelVersionId, p_inputs_hash: inputsHash, p_team_ranks: summary.team_ranks, p_rank_points: summary.rank_points });
      check("ghi tóm tắt mô phỏng", error);
    },
    async ratingDates(modelVersionId, teamIds) {
      if (teamIds.length === 0) return [];
      // Mọi đội được ghi cùng mốc, nên hỏi một đội là đủ.
      const { data, error } = await db.from("ratings").select("as_of").eq("model_version_id", modelVersionId).eq("team_id", teamIds[0]!).order("as_of", { ascending: false }).limit(1000);
      check("đọc các mốc Index", error);
      return (data ?? []).map((r) => String(r.as_of));
    },
    async sharedIndexDate(modelVersionId) {
      const { data, error } = await db.from("shared_ratings").select("as_of").eq("model_version_id", modelVersionId).order("as_of", { ascending: false }).limit(1).maybeSingle();
      check("đọc ngày chụp Index chung", error);
      return data ? String(data.as_of) : null;
    },
    async recordSharedIndex(modelVersionId, asOf, rows) {
      const { error } = await db.from("shared_ratings").upsert(rows.map((r) => ({ ...r, model_version_id: modelVersionId, as_of: asOf })), { onConflict: "model_version_id,as_of,team_id", ignoreDuplicates: true });
      check("ghi Index chung", error);
    },
    async recordRatings(modelVersionId, asOf, rows) {
      const { error } = await db.from("ratings").upsert(rows.map((r) => ({ ...r, model_version_id: modelVersionId, as_of: asOf })), { onConflict: "team_id,model_version_id,as_of", ignoreDuplicates: true });
      check("ghi Index", error);
    },
    async openQuestionKinds(seasonId) {
      const { data, error } = await db.from("questions").select("kind").eq("season_id", seasonId).eq("status", "open");
      check("đọc câu hỏi còn mở", error);
      return (data ?? []).map((r) => String(r.kind));
    },
    async resolveQuestions(seasonId, winners) {
      const { data, error } = await db.rpc("resolve_season_questions", { p_season_id: seasonId, p_winners: winners });
      if (error?.code === "PGRST202") return null;
      check("đóng câu hỏi cả mùa", error);
      return Number(data);
    },
    async record(run) {
      const { error } = await db.rpc("record_season_forecast", {
        p_season_id: run.season_id, p_model_version_id: run.model_version_id, p_seed: run.seed, p_iterations: run.iterations, p_inputs_hash: run.inputs_hash, p_rows: run.rows, ...(run.as_of ? { p_as_of: run.as_of } : {}),
      });
      check("ghi mô phỏng mùa", error);
    },
    async lock(rows) {
      // Ba cột cuối do trigger ghi đè; gửi giá trị giữ chỗ vì cột không cho rỗng.
      const { error } = await db.from("predictions").insert(rows.map((r) => ({ ...r, kickoff_at: "epoch", locked_at: "epoch", content_hash: "-" })));
      check("khoá dự đoán", error);
    },
  };
}

export function createInflationStore(url: string, serviceKey: string): InflationStore {
  const db = connect(url, serviceKey);
  const { primaryModel, indicatorId, observed } = createThresholdStore(url, serviceKey);
  return {
    primaryModel, indicatorId, observed,
    async settle() {
      const { data, error } = await db.rpc("settle_inflation_questions");
      check("chốt câu hỏi lạm phát", error);
      return Number(data);
    },
    async openTarget() {
      const { data, error } = await db.from("questions").select("target_period").eq("kind", "inflation").eq("status", "open").order("target_period").limit(1).maybeSingle();
      check("đọc câu hỏi lạm phát", error);
      return data ? String(data.target_period) : null;
    },
    async open(question) {
      const { data, error } = await db.rpc("open_inflation_question", { p: question });
      check("mở câu hỏi lạm phát", error);
      return data === null ? null : Number(data);
    },
  };
}
