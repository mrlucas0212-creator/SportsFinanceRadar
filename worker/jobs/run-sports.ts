// Chạy: npm run ingest:sports. Cần SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và HIGHLIGHTLY_KEY. Hạn gói Pro 7.500 lượt mỗi ngày dùng chung với Worker tỉ số (3.500, 0070).
import { MARGIN_LEAGUES } from "../../packages/engine/match/margin-leagues.ts";
import { createSports } from "../ingest/highlightly/sports.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { ingestSports } from "./ingest-sports.ts";
import { createSportsStore } from "./sports-store.ts";

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, HIGHLIGHTLY_KEY: api_key } = process.env;
if (!url || !key || !api_key) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc HIGHLIGHTLY_KEY");
/** 48 lượt chạy mỗi ngày × 60 = 2.880. Lượt chạy tay để nạp lần đầu thì đặt BUDGET lớn hơn. */
const budget = Math.min(2000, Math.max(1, Number(process.env.BUDGET || 60)));
const store = createSportsStore(url, key);
if (!(await store.ready())) console.log("::warning::Chưa có bảng đa môn (migration 0071 chưa chạy): bỏ qua.");
else {
  const { failures } = await ingestSports({ store, api: createSports({ api_key, budget, acquire: createRateLimiter({ per_minute: 300, per_day: 2000 }) }), models: MARGIN_LEAGUES });
  for (const f of failures) console.log(`::warning::${f}`);
  // Một hai giải trục trặc thì lượt sau tự bù; hỏng hàng loạt mới báo đỏ.
  if (failures.length >= 6) process.exitCode = 1;
}
