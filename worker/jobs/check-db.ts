// Kiểm cơ sở dữ liệu đã chạy đủ migration và khoá quyền đúng chưa. Chỉ đọc, chỉ dùng khoá công khai.
// Chạy: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run check:db
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("Thiếu SUPABASE_URL hoặc SUPABASE_ANON_KEY");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Mỗi migration để lại ít nhất một thứ người đọc thấy được. */
const READABLE: [migration: string, table: string, columns: string][] = [
  ["0001", "categories", "slug"],
  ["0001", "posts", "slug"],
  ["0002", "matches", "id"],
  ["0003", "questions", "id"],
  ["0003", "predictions", "id"],
  ["0004", "data_sources", "key,may_display"],
  ["0005", "indicators", "slug_vi,transform"],
  ["0005", "current_observations", "period"],
  ["0007", "season_squads", "is_current"],
];
const PRIVATE = ["job_runs", "raw_payloads", "provider_ids", "settings", "match_reports", "entity_review_queue", "market_policies"];
const DENIED = "42501"; // Postgres: không đủ quyền

let failed = 0;
function report(ok: boolean, line: string) {
  if (!ok) failed++;
  console.log(`${ok ? "đạt " : "LỖI "} ${line}`);
}

for (const [migration, table, columns] of READABLE) {
  const { data, error } = await db.from(table).select(columns).limit(1000);
  report(!error, `${migration} ${table}: ${error ? `${error.code ?? ""} ${error.message}` : `đọc được, ${data.length} dòng`}`);
}
for (const table of PRIVATE) {
  const { error } = await db.from(table).select("*").limit(1);
  report(error?.code === DENIED, `kín ${table}: ${error ? (error.code === DENIED ? "người ngoài bị từ chối" : `${error.code ?? ""} ${error.message}`) : "NGƯỜI NGOÀI ĐỌC ĐƯỢC"}`);
}
{
  const { error } = await db.from("model_versions").select("params").limit(1);
  report(error?.code === DENIED, `kín model_versions.params: ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI ĐỌC ĐƯỢC")}`);
}
{
  const { error } = await db.rpc("ingest_observations", { p_source: "ecb", p_key: "khong-co", p_rows: [] });
  report(error?.code === DENIED, `kín ingest_observations(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
}
{
  const { error } = await db.rpc("ingest_squad", { p_source: "football-data-org", p_season_key: "khong-co", p: {} });
  report(error?.code === DENIED, `kín ingest_squad(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
}
{
  const { error } = await db.rpc("record_season_forecast", { p_season_id: 0, p_model_version_id: 0, p_seed: 0, p_iterations: 1, p_inputs_hash: "", p_rows: [] });
  report(error?.code === DENIED, `kín record_season_forecast(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
  const { data } = await db.from("seasons").select("rules_source_url").not("rules", "is", null);
  report((data?.length ?? 0) > 0, `0008 luật giải có nguồn: ${data?.map((s) => s.rules_source_url).join(", ") || "chưa có"}`);
}
{
  const { error } = await db.from("players").select("birth_date").limit(1);
  report(error?.code === DENIED, `0012 kín players.birth_date: ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI ĐỌC ĐƯỢC")}`);
  const minors = await db.from("player_births").select("player_id").not("minor_age", "is", null).not("birth_date", "is", null);
  report(!minors.error && minors.data.length === 0, `0012 người chưa đủ 18 tuổi không lộ ngày sinh: ${minors.error?.message ?? `${minors.data?.length} dòng sai`}`);
}
{
  const { error } = await db.rpc("score_predictions");
  report(error?.code === DENIED, `0010 kín score_predictions(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
  const totals = await db.from("prediction_score_totals").select("source").limit(1);
  report(!totals.error, `0010 bảng điểm cộng dồn: ${totals.error?.message ?? "đọc được"}`);
}
{
  const { error } = await db.rpc("record_match_stakes", { p_season_id: 0, p_model_version_id: 0, p_inputs_hash: "", p_rows: [] });
  report(error?.code === DENIED, `0011 kín record_match_stakes(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
  const stakes = await db.from("match_stakes").select("match_id").limit(1);
  report(!stakes.error, `0011 độ quan trọng của trận: ${stakes.error?.message ?? "đọc được"}`);
}
{
  const { error } = await db.rpc("record_simulation_summary", { p_season_id: 0, p_model_version_id: 0, p_inputs_hash: "", p_team_ranks: [], p_rank_points: [] });
  report(error?.code === DENIED, `0013 kín record_simulation_summary(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
  const summary = await db.from("simulation_summaries").select("simulation_run_id").limit(1);
  report(!summary.error, `0013 tóm tắt mô phỏng: ${summary.error?.message ?? "đọc được"}`);
}
{
  const { data, error } = await db.from("competitions").select("slug_en,seasons(rules,rules_source_url)").eq("is_focus", true);
  const rows = (data ?? []) as { slug_en: string; seasons: { rules: unknown; rules_source_url: string | null }[] }[];
  const bad = rows.filter((c) => c.seasons.some((s) => s.rules !== null && !s.rules_source_url)).map((c) => c.slug_en);
  report(!error && bad.length === 0, `0015–0021 điều lệ nào cũng có nguồn: ${error?.message ?? (bad.length ? `THIẾU NGUỒN: ${bad.join(", ")}` : `${rows.filter((c) => c.seasons.some((s) => s.rules !== null)).map((c) => c.slug_en).join(", ")} đã có điều lệ`)}`);
}
{
  const { count, error } = await db.from("matches").select("id", { count: "exact", head: true }).eq("kickoff_confirmed", false);
  report(!error, `0017 cột kickoff_confirmed: ${error?.message ?? `${count ?? 0} trận chưa chốt giờ`}`);
}
{
  const { count, error } = await db.from("teams").select("id", { count: "exact", head: true }).not("venue_id", "is", null);
  const fn = await db.rpc("ingest_team_venue", { p: {} });
  report(!error && fn.error?.code !== "PGRST202", `0019 sân từ Wikidata: ${fn.error?.code === "PGRST202" ? "CHƯA CÓ hàm ingest_team_venue" : `${count ?? 0} đội đã có sân`}`);
}
{
  const { count, error } = await db.from("current_player_season_stats").select("player_id", { count: "exact", head: true });
  report(!error, `0023 số liệu ghi bàn: ${error?.message ?? `${count ?? 0} cầu thủ có số`}`);
}
{
  const { count, error } = await db.from("teams").select("id", { count: "exact", head: true }).not("code", "is", null);
  const past = await db.from("past_results").select("id", { count: "exact", head: true });
  report(!past.error, `0025 kết quả mùa trước: ${past.error ? (["PGRST205", "42P01"].includes(past.error.code) ? "CHƯA CÓ bảng past_results" : past.error.message) : `${past.count ?? 0} trận`}`);
  const goals = await db.from("player_past_seasons").select("id", { count: "exact", head: true });
  report(!goals.error, `0026 số bàn các mùa trước: ${goals.error ? (["PGRST205", "42P01"].includes(goals.error.code) ? "CHƯA CÓ bảng player_past_seasons" : goals.error.message) : `${goals.count ?? 0} dòng`}`);
  report(!error, `0024 mã ba chữ của đội: ${error?.code === "42703" ? "CHƯA CÓ cột teams.code" : (error?.message ?? `${count ?? 0} đội đã có mã`)}`);
}
{
  const { data, error } = await db.from("competitions").select("format,is_focus").eq("slug_en", "champions-league").maybeSingle();
  report(!error && data?.format === "cup" && data.is_focus === false, `0028 Champions League: ${error?.message ?? (data ? "đã khai báo, chỉ gom dữ liệu" : "CHƯA khai báo")}`);
}
{
  const { data, error } = await db.from("competitions").select("slug_en,seasons(rules)").in("slug_en", ["premier-league", "bundesliga"]).overrideTypes<{ slug_en: string; seasons: { rules: { tiebreakers?: string[] } | null }[] }[], { merge: false }>();
  const done = (data ?? []).filter((c) => c.seasons.some((s) => s.rules?.tiebreakers?.includes("head_to_head_away_goals"))).map((c) => c.slug_en);
  report(!error && done.length === 2, `0029 bàn sân khách khi bằng điểm: ${error?.message ?? (done.length === 2 ? "đã có ở Ngoại hạng Anh và Bundesliga" : `CHƯA chạy (mới có: ${done.join(", ") || "chưa giải nào"})`)}`);
}
{
  const { data, error } = await db.from("competitions").select("slug_en,seasons(rules)").eq("is_focus", true).overrideTypes<{ slug_en: string; seasons: { rules: { europe?: { europa_rank?: number } } | null }[] }[], { merge: false }>();
  const done = (data ?? []).filter((c) => c.seasons.some((s) => s.rules?.europe?.europa_rank)).length;
  report(!error && done === 5, `0030 suất cúp châu Âu: ${error?.message ?? (done === 5 ? "đã khai báo cho năm giải" : `CHƯA chạy (mới có ${done} giải)`)}`);
}
{
  const { data, error } = await db.from("competitions").select("seasons(rules,rules_source_url)").eq("slug_en", "champions-league").maybeSingle().overrideTypes<{ seasons: { rules: { league_phase?: unknown } | null; rules_source_url: string | null }[] }, { merge: false }>();
  const ok = (data?.seasons ?? []).some((s) => s.rules?.league_phase && s.rules_source_url);
  report(!error && ok, `0031 điều lệ Champions League: ${error?.message ?? (ok ? "đã khai báo, có nguồn" : "CHƯA chạy")}`);
}
{
  const { data, error } = await db.from("questions").select("kind").in("kind", ["top8", "top24"]);
  const ok = new Set((data ?? []).map((q) => q.kind)).size === 2;
  report(!error && ok, `0033 cơ hội vòng phân hạng Champions League: ${error?.message ?? (ok ? "đã khai báo hai câu hỏi" : "CHƯA chạy")}`);
}
{
  const { data, error } = await db.from("questions").select("kind").in("kind", ["last16", "quarter", "semi", "final"]);
  const ok = new Set((data ?? []).map((q) => q.kind)).size === 4;
  report(!error && ok, `0052 nhánh đấu loại Champions League: ${error?.message ?? (ok ? "đã khai báo các chặng" : "CHƯA chạy")}`);
}
{
  const { count, error } = await db.from("teams").select("id", { count: "exact", head: true }).not("crest_url", "is", null);
  report(!error, `0034 huy hiệu đội: ${error?.code === "42703" ? "CHƯA CÓ cột teams.crest_url" : (error?.message ?? `${count ?? 0} đội đã có huy hiệu`)}`);
}
{
  const { data, error } = await db.from("competitions").select("slug_en").in("slug_en", ["championship", "eredivisie", "primeira-liga", "brasileirao"]);
  report(!error && data?.length === 4, `0035 bốn giải chỉ số liệu: ${error?.message ?? (data?.length === 4 ? "đã khai báo" : `CHƯA chạy (mới có ${data?.length ?? 0} giải)`)}`);
}
{
  const { data, error } = await db.from("authors").select("slug").eq("slug", "ban-bien-tap");
  report(!error && data?.length === 1, `0036 CMS bài có cấu trúc: ${error?.message ?? (data?.length === 1 ? "đã có bảng và tác giả mặc định" : "CHƯA chạy")}`);
}
{
  const { data, error } = await db.rpc("article_ready", { report: { errors: [], checked_at: "x" } });
  report(!error && data === true, `0037 khoá bài còn lỗi: ${error ? (error.code === "PGRST202" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { data, error } = await db.from("authors").select("name").eq("slug", "ban-bien-tap").maybeSingle();
  report(!error && data?.name === "Ban biên tập Sports Finance Radar", `0038 tên Sports Finance Radar: ${error?.message ?? (data?.name === "Ban biên tập Sports Finance Radar" ? "đã đổi" : "CHƯA chạy")}`);
}{
  const { error } = await db.from("question_scores").select("question_id").limit(1);
  report(!error, `0039 đóng và chấm câu hỏi cả mùa: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.from("threshold_scores").select("question_id").limit(1);
  report(!error, `0051 câu hỏi ngưỡng tài chính: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const inflation = await db.from("inflation_scores").select("question_id").limit(1);
  report(!inflation.error, `0058 câu hỏi lạm phát: ${inflation.error ? (inflation.error.code === "PGRST205" || inflation.error.code === "42P01" ? "CHƯA chạy" : inflation.error.message) : "đã có"}`);
  const { error } = await db.from("fed_scores").select("question_id").limit(1);
  report(!error, `0055 câu hỏi cuộc họp Fed: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
  const meetings = await db.from("fed_meetings").select("meeting").limit(1);
  report(meetings.error?.code === DENIED, `0055 kín fed_meetings: ${meetings.error?.code === DENIED ? "người ngoài bị từ chối" : (meetings.error?.message ?? "NGƯỜI NGOÀI ĐỌC ĐƯỢC")}`);
}
{
  // Hàm cũ báo "hành động không hợp lệ" trước khi tìm mục; hàm mới nhận "publish" nên báo không có mục.
  const { error } = await db.rpc("kb_review", { p_id: -1, p_action: "publish" });
  report(error?.code === "P0002" || error?.code === "42501", `0044 đăng công khai mục kho: ${error?.code === "22023" ? "CHƯA chạy" : error?.code === "PGRST202" ? "CHƯA chạy 0043" : "đã có"}`);
}
{
  const { error } = await db.rpc("suggest_kb", { p_tags: ["a"] });
  report(!error, `0043 gợi ý và duyệt kho tri thức: ${error ? (error.code === "PGRST202" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  // Người ngoài gọi được hàm tìm và nhận danh sách (rỗng khi chưa có mục công khai) nghĩa là 0042 đã chạy.
  const { error } = await db.rpc("search_kb", { p_query: "a" });
  report(!error, `0042 kho tri thức: ${error ? (error.code === "PGRST202" ? "CHƯA chạy" : error.message) : "đã có, tìm kiếm chạy được"}`);
}
{
  const { error } = await db.from("data_issues").select("id").limit(1);
  report(error?.code === DENIED, `0041 sổ vấn đề dữ liệu: ${error?.code === DENIED ? "đã có, người ngoài bị từ chối" : error ? (error.code === "PGRST205" ? "CHƯA chạy" : error.message) : "NGƯỜI NGOÀI ĐỌC ĐƯỢC"}`);
}
{
  // Người ngoài bị từ chối (42501) nghĩa là view đã có và đang kín; không tìm thấy nghĩa là chưa chạy.
  const { error } = await db.from("shadow_comparison").select("shadow_version").limit(1);
  report(error?.code === DENIED, `0040 so bản bóng: ${error?.code === DENIED ? "đã có, người ngoài bị từ chối" : error ? (error.code === "PGRST205" ? "CHƯA chạy" : error.message) : "NGƯỜI NGOÀI ĐỌC ĐƯỢC"}`);
}
{
  const { error } = await db.rpc("resolve_season_questions", { p_season_id: 0, p_winners: {} });
  report(error?.code === DENIED || error?.code === "PGRST202", `kín resolve_season_questions(): ${error?.code === DENIED ? "người ngoài bị từ chối" : error?.code === "PGRST202" ? "chưa có hàm" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
}

{
  const { error } = await db.rpc("article_edit_apply", { p_id: -1, p_kind: "typo" });
  report(error?.code === DENIED, `0046 sửa bài đang đăng: ${error?.code === DENIED ? "đã có, người ngoài bị từ chối" : error?.code === "PGRST202" ? "CHƯA chạy" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
}

{
  // Hàm thuần, ai gọi cũng được: hỏi thử hai mốc cách nhau 25 giờ.
  const { data, error } = await db.rpc("lock_in_force", { p_locked_for: "2026-01-01T00:00:00Z", p_kickoff: "2026-01-02T01:00:00Z" });
  report(data === false, `0048 khoá lại khi trận dời ngày: ${error?.code === "PGRST202" ? "CHƯA chạy" : (error?.message ?? "đã có")}`);
}

{
  const { error } = await db.rpc("article_machine_recap_submit", { p: {} });
  report(error?.code === "42501", `0065 bài sau trận do máy soạn: ${error?.code === "PGRST202" ? "CHƯA chạy" : error?.code === "42501" ? "đã có, khách không gọi được" : (error?.message ?? "KHÁCH GỌI ĐƯỢC, phải thu hồi quyền")}`);
}

{
  const { error } = await db.from("match_moments").select("id").limit(1);
  report(!error, `0067 dòng thời gian tỉ số: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
}

{
  const { error } = await db.from("match_details").select("match_id").limit(1);
  report(!error, `0069 chi tiết trận: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
}

{
  // Khách không được gọi: có hàm thì bị từ chối quyền (42501), chưa có thì PostgREST trả PGRST202.
  const { error } = await db.rpc("article_machine_submit", { p: {} });
  report(error?.code === "42501", `0050 bài máy soạn vào hàng chờ duyệt: ${error?.code === "PGRST202" ? "CHƯA chạy" : error?.code === "42501" ? "đã có, khách không gọi được" : (error?.message ?? "KHÁCH GỌI ĐƯỢC, phải thu hồi quyền")}`);
}

// 0027 (chấm theo 90 phút) chỉ đổi thân hàm score_predictions(): khoá công khai không đọc được thân hàm nên không kiểm ở đây.
{
  // anon không được gọi; hàm chưa có thì PostgREST trả PGRST202.
  const { error } = await db.rpc("maintain_storage");
  report(error?.code !== "PGRST202", `0018 hàm maintain_storage: ${error?.code === "PGRST202" ? "CHƯA CÓ" : "có"}`);
}
{
  const { error } = await db.rpc("record_match_expectations", { p_model_version_id: 0, p_rows: [] });
  report(error?.code === DENIED, `0014 kín record_match_expectations(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
  const rows = await db.from("match_expectations").select("match_id").limit(1);
  report(!rows.error, `0014 xác suất tính lại: ${rows.error?.message ?? "đọc được"}`);
}
{
  const rows = await db.from("shared_ratings").select("team_id").limit(1);
  report(!rows.error, `0032 Radar Index chung: ${rows.error?.message ?? "đọc được"}`);
  const { error } = await db.from("shared_ratings").insert({ model_version_id: 0, as_of: "2000-01-01", team_id: 0, rating: 1, rating_sd: 1, rank: 1 });
  report(error?.code === DENIED, `0032 kín shared_ratings: ${error?.code === DENIED ? "người ngoài không ghi được" : (error?.message ?? "NGƯỜI NGOÀI GHI ĐƯỢC")}`);
}
{
  const { data } = await db.from("data_sources").select("key").eq("may_display", true).order("key");
  const shown = (data ?? []).map((s) => s.key).join(", ");
  report(["bls", "ecb", "football-data-org", "nyfed"].every((k) => shown.split(", ").includes(k)) && shown.split(", ").every((k) => ["bls", "ecb", "football-data-org", "nyfed", "wikidata", "ustreasury", "worldbank", "highlightly"].includes(k)), `0006–0007, 0019 nguồn được hiện: ${shown || "chưa có"}`);
}
{
  const { error } = await db.rpc("season_trend", { p_season_id: 0, p_kind: "title", p_team_ids: [] });
  report(!error, `0061 kết quả không lùi, xác suất theo ngày: ${error ? (error.code === "PGRST202" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.from("match_revisions").select("id").limit(1);
  report(!error, `0062 sổ đính chính công khai: ${error ? (error.code === DENIED ? "CHƯA chạy" : error.message) : "đọc được"}`);
}
{
  const { error } = await db.from("prediction_scores_current").select("prediction_id").limit(1);
  report(!error, `0063 chấm lại khi nguồn sửa tỉ số: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.from("prediction_score_groups").select("league").limit(1);
  report(!error, `0064 bảng điểm theo giải và tuần: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.from("prediction_duel").select("matches").limit(1);
  report(!error, `0066 độ khớp và so cặp trên dự đoán đã khoá: ${error ? (error.code === "PGRST205" || error.code === "42P01" ? "CHƯA chạy" : error.message) : "đã có"}`);
{
  const { error } = await db.from("prediction_surprises").select("source").limit(1);
  report(error?.code === "42501", `0068 sổ sai số: ${error?.code === "42501" ? "đã có, người đọc ẩn danh không đọc được" : error ? "CHƯA chạy" : "LỖI: người đọc ẩn danh đọc được"}`);
}
}
{
  const { error } = await db.from("match_details").select("clock_at").limit(1);
  report(!error, `0074 bảng tỉ số theo giải: ${error ? (error.code === "42703" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.from("match_details").select("ended_at").limit(1);
  report(!error, `0075 hết trận theo nguồn nhanh: ${error ? (error.code === "42703" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.from("fast_results").select("match_id").limit(1);
  report(!error, `0076 chốt tạm theo nguồn nhanh: ${error ? (error.code === "PGRST205" ? "CHƯA chạy" : error.message) : "đã có"}`);
}
{
  const { error } = await db.rpc("settle_fast");
  report(error?.code === DENIED, `0076 kín settle_fast(): ${error?.code === DENIED ? "người ngoài bị từ chối" : (error?.message ?? "NGƯỜI NGOÀI GỌI ĐƯỢC")}`);
}
console.log(failed === 0 ? "Tất cả đạt" : `${failed} mục lỗi`);
if (failed > 0) process.exitCode = 1;
