// Chạy: npm run ingest:football. Cần SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và FOOTBALL_DATA_ORG_KEY trong môi trường.
import { createFootballDataOrg, FREE_PLAN } from "../ingest/football-data-org/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { ingestFootball } from "./ingest-football.ts";
import { createFootballStore } from "./store.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const api_key = process.env.FOOTBALL_DATA_ORG_KEY;
if (!url || !key || !api_key) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc FOOTBALL_DATA_ORG_KEY");

const provider = createFootballDataOrg({ api_key, acquire: createRateLimiter(FREE_PLAN) });
const { failures, warnings } = await ingestFootball({ store: createFootballStore(url, key), provider });
for (const w of warnings) console.log(`::warning::${w}`);
for (const f of failures) console.error(f);
if (failures.length > 0) process.exitCode = 1; // GitHub Actions báo đỏ và gửi email
