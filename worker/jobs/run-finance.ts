// Chạy: npm run ingest:finance. Cần SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY trong môi trường; nên có BLS_API_KEY.
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { ingestFinance } from "./ingest-finance.ts";
import { runFedMeetings } from "./fed-questions.ts";
import { runInflation } from "./inflation-questions.ts";
import { createFedStore, createFinanceStore, createInflationStore, createThresholdStore } from "./store.ts";
import { runThresholds } from "./threshold-questions.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY");

const acquire = createRateLimiter({ per_minute: 10, per_day: 20 });
const { saved, failures, warnings } = await ingestFinance({ store: createFinanceStore(url, key), acquire, blsKey: process.env.BLS_API_KEY });
console.log(`Xong: thêm ${saved} dòng, ${failures.length} lỗi, ${warnings.length} lần lấy hụt`);
// Chạy sau khi nạp để dùng số vừa công bố. Lỗi ở đây không làm mất số đã nạp, nhưng vẫn báo đỏ.
await runThresholds({ store: createThresholdStore(url, key) }).catch((e: unknown) => failures.push(`Câu hỏi ngưỡng: ${e instanceof Error ? e.message : String(e)}`));
await runFedMeetings({ store: createFedStore(url, key) }).catch((e: unknown) => failures.push(`Câu hỏi cuộc họp Fed: ${e instanceof Error ? e.message : String(e)}`));
await runInflation({ store: createInflationStore(url, key) }).catch((e: unknown) => failures.push(`Câu hỏi lạm phát: ${e instanceof Error ? e.message : String(e)}`));
for (const w of warnings) console.log(`::warning::${w}`);
for (const f of failures) console.error(f);
if (failures.length > 0) process.exitCode = 1; // GitHub Actions báo đỏ và gửi email
