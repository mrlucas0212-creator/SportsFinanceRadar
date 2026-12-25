// Hỏi nguồn một lần rồi in ra điều Worker sẽ gửi, không ghi gì. Chạy trước khi đặt Worker để biết lời gọi còn đúng dạng.
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { COMPETITIONS } from "../jobs/competitions.ts";
import { liveRows } from "./live.ts";

const provider = createFootballDataOrg({ api_key: process.env.FOOTBALL_DATA_ORG_KEY ?? "", acquire: createRateLimiter({ per_minute: 8, per_day: 5 }), rate_waits: 0 });
const now = Date.now(), day = (t: number) => new Date(t).toISOString().slice(0, 10);
const { data } = await provider.matchesBetween(COMPETITIONS.map((c) => c.code), day(now - 4 * 3_600_000), day(now + 86_400_000));
const by = new Map<string, number>();
for (const m of data) by.set(m.status, (by.get(m.status) ?? 0) + 1);
console.log(`Nguồn trả ${data.length} trận: ${[...by].map(([s, n]) => `${s} ${n}`).join(", ") || "không có"}. Trong giờ lúc này: ${JSON.stringify(liveRows(data, now))}`);
