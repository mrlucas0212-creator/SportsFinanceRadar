// Chạy: npm run ingest:football. Cần SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và FOOTBALL_DATA_ORG_KEY trong môi trường.
import { createFootballDataOrg, FREE_PLAN, rememberSeasons } from "../ingest/football-data-org/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { declared, ingestFootball } from "./ingest-football.ts";
import { checkData } from "./check-data.ts";
import { missed, snapshot, type InPlay } from "./live-watch.ts";
import { fillExpectations } from "./expectations.ts";
import { forecastSeasons } from "./forecast-season.ts";
import { resolveQuestions } from "./resolve-questions.ts";
import { LOCK_HOURS, predictMatches } from "./predict-matches.ts";
import { recordSharedIndex } from "./shared-index.ts";
import { ingestFounded, ingestVenues } from "./ingest-venues.ts";
import { ingestScorers } from "./ingest-scorers.ts";
import { settleFast } from "./settle-fast.ts";
import { ingestPast } from "./ingest-past.ts";
import { describeStorage } from "./storage.ts";
import { createFootballStore, createPredictStore } from "./store.ts";
import { surpriseLine } from "./surprises.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const api_key = process.env.FOOTBALL_DATA_ORG_KEY;
if (!url || !key || !api_key) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc FOOTBALL_DATA_ORG_KEY");

const provider = rememberSeasons(createFootballDataOrg({ api_key, acquire: createRateLimiter(FREE_PLAN) }));
const store = createPredictStore(url, key);
// Giải chưa có trong cơ sở dữ liệu (migration chưa chạy) thì bỏ qua, không báo đỏ. Không có giải nào mới là lỗi.
const { ready: all, waiting } = await declared(store, provider.name);
// Giải chỉ nạp (đang gom dữ liệu) không đi qua mô hình, mô phỏng, danh sách ghi bàn hay lịch sử.
const competitions = all.filter((c) => !c.ingest_only);
if (waiting.length > 0) console.log(`Chưa khai báo trong cơ sở dữ liệu, bỏ qua: ${waiting.map((c) => c.code).join(", ")}`);
if (all.length === 0) throw new Error("Chưa khai báo mùa giải nào trong cơ sở dữ liệu");
const before = await snapshot(store, provider.name, all).catch((): InPlay[] => []); // canh Worker tỉ số: không đọc được thì bỏ qua lần này
const { failures, warnings, behind } = await ingestFootball({ store: createFootballStore(url, key), provider, competitions: all });
// Worker tỉ số bỏ lỡ trận thì báo đỏ để chủ dự án nhận thư; các bước sau vẫn chạy bình thường.
if (before.length > 0) {
  try {
    const ids = new Set(before.map((m) => m.id)), seasons = await Promise.all(all.map((c) => store.seasonId(provider.name, c.key)));
    const after = (await Promise.all(seasons.filter((id) => id !== null).map((id) => store.matches(id)))).flat().filter((m) => ids.has(m.id));
    const late = missed(before, after);
    if (late) failures.push(late);
    else console.log(`Worker tỉ số theo kịp ${before.length} trận trong giờ`);
  } catch (error) {
    warnings.push(`live-watch: ${error instanceof Error ? error.message : String(error)}`);
  }
}
// Nguồn chính im quá sáu giờ sau trận thì chốt tạm theo nguồn nhanh; nguồn chính về thì đối chiếu. Chạy trước mô hình và việc chấm.
warnings.push(...(await settleFast({ settle: () => store.settleFast() })).warnings);
// Kiểm dữ liệu vừa nạp trước khi mô hình dùng: điều sai thành cảnh báo cho người xem, không chặn lượt chạy.
warnings.push(...(await checkData({ store, source: provider.name, competitions: all })).warnings);
// Khoá dự đoán sau khi nạp, để mô hình thấy kết quả mới nhất.
const window_hours = Number(process.env.PREDICT_WINDOW_HOURS) || LOCK_HOURS;
// Cúp liên giải chỉ đi qua việc khoá dự đoán; mô hình chưa được kiểm trên trận cúp thì việc này tự bỏ qua.
const cups = all.filter((c) => c.shared_with);
for (const out of [await predictMatches({ store, provider, competitions: [...competitions, ...cups], window_hours, behind }), await forecastSeasons({ store, provider, competitions: [...competitions, ...cups], backfill: process.env.FORECAST_BACKFILL === "true" }), await fillExpectations({ store, provider, competitions })]) {
  failures.push(...out.failures);
  warnings.push(...out.warnings);
}
// Đóng câu hỏi cả mùa của giải đã đá xong (sau đó điểm tự có ở view `question_scores`). Lỗi chỉ là cảnh báo.
warnings.push(...(await resolveQuestions({ store, provider, competitions: [...competitions, ...cups] })).warnings);
// Chấm các dự đoán của trận vừa có kết quả. Cơ sở dữ liệu chưa có 0010 thì chỉ cảnh báo.
try {
  const scored = await store.scorePredictions();
  if (scored > 0) console.log(`Chấm điểm: ${scored} dự đoán`);
} catch (error) {
  warnings.push(`score: ${error instanceof Error ? error.message : String(error)}`);
}
// Bản bóng so với bản chính trên cùng trận: in ra để người xem trong nhật ký lượt chạy. Không công khai, không ảnh hưởng trang.
try {
  for (const r of (await store.shadowReport()) ?? []) {
    console.log(`Bản bóng ${r.shadow_version}: ${r.matches} trận, Brier ${r.brier_shadow} so với bản chính ${r.brier_primary}; hơn ${r.shadow_better_by}${r.standard_error === null ? "" : ` ± ${r.standard_error}`}`);
  }
} catch (error) {
  warnings.push(`shadow: ${error instanceof Error ? error.message : String(error)}`);
}
// Sổ sai số, bước đếm: kết quả đã nói là khó xảy ra có xảy ra nhiều hơn hẳn không. Không công khai, không ảnh hưởng trang.
try {
  for (const r of (await store.surprises()) ?? []) console.log(surpriseLine(r));
} catch (error) {
  warnings.push(`surprises: ${error instanceof Error ? error.message : String(error)}`);
}
// Radar Index chung giữa các giải, mỗi ngày một lần chụp. Lỗi chỉ là cảnh báo.
warnings.push(...(await recordSharedIndex({ store, provider, cups })).warnings);
// Danh sách ghi bàn, mỗi giải mỗi ngày một lần. Lỗi chỉ là cảnh báo.
warnings.push(...(await ingestScorers({ store, provider, competitions })).warnings);
// Kết quả các mùa trước cho lịch sử đối đầu, mỗi giải 30 ngày một lần. Lỗi chỉ là cảnh báo.
warnings.push(...(await ingestPast({ store, provider, competitions })).warnings);
// Sân nhà từ Wikidata, mỗi tuần một lần. Lỗi chỉ là cảnh báo.
// Wikidata không đòi khoá, nhưng mọi nguồn đều đi qua bộ giới hạn: tối đa 5 lượt mỗi phút, 20 lượt mỗi ngày.
const wikidataTurn = createRateLimiter({ per_minute: 5, per_day: 20 });
const wikidata: typeof fetch = async (...args) => { await wikidataTurn(); return fetch(...args); };
warnings.push(...(await ingestVenues({ store, fetch: wikidata, force: process.env.VENUES_FORCE === "true" })).warnings);
warnings.push(...(await ingestFounded({ store, fetch: wikidata, force: process.env.VENUES_FORCE === "true" })).warnings);
// Dọn bản thô cũ và báo dung lượng: gói Supabase miễn phí có trần 500 MB.
try {
  const report = await store.maintainStorage();
  if (report) {
    const { line, warning } = describeStorage(report);
    console.log(line);
    if (warning) warnings.push(warning);
  }
} catch (error) {
  warnings.push(`storage: ${error instanceof Error ? error.message : String(error)}`);
}
for (const w of warnings) console.log(`::warning::${w}`);
for (const f of failures) console.error(f);
if (failures.length > 0) process.exitCode = 1; // GitHub Actions báo đỏ và gửi email
