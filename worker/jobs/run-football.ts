// Chạy: npm run ingest:football. Cần SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và FOOTBALL_DATA_ORG_KEY trong môi trường.
import { createFootballDataOrg, FREE_PLAN } from "../ingest/football-data-org/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { ingestFootball } from "./ingest-football.ts";
import { fillExpectations } from "./expectations.ts";
import { forecastSeasons } from "./forecast-season.ts";
import { predictMatches } from "./predict-matches.ts";
import { createFootballStore, createPredictStore } from "./store.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const api_key = process.env.FOOTBALL_DATA_ORG_KEY;
if (!url || !key || !api_key) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc FOOTBALL_DATA_ORG_KEY");

const provider = createFootballDataOrg({ api_key, acquire: createRateLimiter(FREE_PLAN) });
const { failures, warnings } = await ingestFootball({ store: createFootballStore(url, key), provider });
// Khoá dự đoán sau khi nạp, để mô hình thấy kết quả mới nhất.
const window_hours = Number(process.env.PREDICT_WINDOW_HOURS) || undefined;
const store = createPredictStore(url, key);
for (const out of [await predictMatches({ store, provider, window_hours }), await forecastSeasons({ store, provider, backfill: process.env.FORECAST_BACKFILL === "true" }), await fillExpectations({ store, provider })]) {
  failures.push(...out.failures);
  warnings.push(...out.warnings);
}
// Chấm các dự đoán của trận vừa có kết quả. Cơ sở dữ liệu chưa có 0010 thì chỉ cảnh báo.
try {
  const scored = await store.scorePredictions();
  if (scored > 0) console.log(`Chấm điểm: ${scored} dự đoán`);
} catch (error) {
  warnings.push(`score: ${error instanceof Error ? error.message : String(error)}`);
}
for (const w of warnings) console.log(`::warning::${w}`);
for (const f of failures) console.error(f);
if (failures.length > 0) process.exitCode = 1; // GitHub Actions báo đỏ và gửi email
