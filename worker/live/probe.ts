// Hỏi nguồn một lần rồi in ra điều Worker sẽ gửi, không ghi gì. Chạy trước khi đặt Worker để biết lời gọi còn đúng dạng.
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { createRateLimiter } from "../ingest/rate-limiter.ts";
import { COMPETITIONS } from "../jobs/competitions.ts";
import { daysToAsk, liveRows } from "./live.ts";

const provider = createFootballDataOrg({ api_key: process.env.FOOTBALL_DATA_ORG_KEY ?? "", acquire: createRateLimiter({ per_minute: 8, per_day: 5 }), rate_waits: 0 });
const now = Date.now(), days = daysToAsk(now);
const { data } = await provider.matchesBetween(COMPETITIONS.map((c) => c.code), ...days);
// Có trận trong khoảng ngày thì phải thấy trận; rỗng là chuyện thường ở ngày nghỉ, nên chỉ in ra.
const by = new Map<string, number>();
for (const m of data) by.set(m.status, (by.get(m.status) ?? 0) + 1);
console.log(`Nguồn trả ${data.length} trận từ ${days[0]} tới trước ${days[1]}: ${[...by].map(([s, n]) => `${s} ${n}`).join(", ") || "không có"}. Trong giờ lúc này: ${JSON.stringify(liveRows(data, now))}`);
