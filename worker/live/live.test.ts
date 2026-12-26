import assert from "node:assert/strict";
import { test } from "node:test";
import { deps } from "./index.ts";
import { daysToAsk, liveRows, runLive } from "./live.ts";
import type { NormalizedMatch } from "../ingest/types.ts";

// Trận và con số là giả.
const NOW = Date.parse("2026-12-26T13:30:00Z");
const match = (over: Partial<NormalizedMatch> = {}): NormalizedMatch => ({
  provider_key: "1", competition: { key: "2021", name: "PL" }, season_key: "2026", round: "17", home: { key: "57", name: "A" }, away: { key: "61", name: "B" }, venue: null,
  kickoff_at: "2026-12-26T12:30:00.000Z", kickoff_confirmed: true, status: "live", minute: null, score: { home: 1, away: 0 }, score_90: null, ...over,
});

test("chỉ gửi trận trong giờ đã có tỉ số; trận xong có hiệp phụ để việc nạp đầy đủ ghi", () => {
  const done = { status: "finished", score: { home: 2, away: 1 } } as const;
  const rows = liveRows([
    match(), match({ provider_key: "2", status: "scheduled", score: null }), match({ provider_key: "3", kickoff_at: "2026-12-26T08:00:00Z" }), match({ provider_key: "4", kickoff_at: "2026-12-26T15:00:00Z" }),
    match({ provider_key: "5", ...done, score_90: done.score }), match({ provider_key: "6", ...done, score_90: { home: 1, away: 1 } }), match({ provider_key: "7", status: "postponed", score: null }),
  ], NOW);
  assert.deepEqual(rows, [{ key: "1", status: "live", home: 1, away: 0 }, { key: "5", status: "finished", home: 2, away: 1 }]);
});

test("không có trận trong giờ thì không hỏi nguồn; có trận mà chưa có gì để gửi thì không gửi", async () => {
  const never = async () => { throw new Error("không được gọi"); };
  assert.deepEqual(await runLive({ due: async () => 0, matches: never, send: never, now: () => NOW }), { due: 0, asked: false, sent: 0, changed: 0 });
  assert.deepEqual(await runLive({ due: async () => 1, matches: async () => ({ data: [] }), send: never, now: () => NOW }), { due: 1, asked: true, sent: 0, changed: 0 });
  // Sau nửa đêm UTC vẫn hỏi cả ngày hôm trước.
  const asked: string[] = [];
  await runLive({ due: async () => 1, matches: async (...d) => { asked.push(...d); return { data: [] }; }, send: never, now: () => Date.parse("2026-12-27T00:30:00Z") });
  assert.deepEqual(asked, ["2026-12-26", "2026-12-28"]);
  // Giữa ngày: ngày đầu và ngày cuối không bao giờ trùng nhau, vì nguồn bỏ ngày cuối.
  assert.deepEqual(daysToAsk(NOW), ["2026-12-26", "2026-12-27"]);
});

test("một lượt có trận là đúng ba lời gọi; khoá football-data.org chỉ gửi tới nguồn, khoá tỉ số chỉ gửi tới cơ sở dữ liệu", async (t) => {
  const calls: { url: URL; init: RequestInit }[] = [];
  const now = Date.now(), at = new Date(now - 3_600_000).toISOString();
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url: new URL(url), init });
    if (url.includes("football-data")) return Response.json({ matches: [{ id: 9, utcDate: at, status: "IN_PLAY", matchday: 17, competition: { id: 2021, name: "PL" }, season: { startDate: "2026-08-15" }, homeTeam: { id: 57, name: "A" }, awayTeam: { id: 61, name: "B" }, score: { duration: "REGULAR", fullTime: { home: 0, away: 1 } } }] });
    return Response.json(url.includes("rpc") ? 1 : [{ id: 1 }]);
  });
  const run = await runLive(deps({ SUPABASE_URL: "https://db.vi-du.test", SUPABASE_ANON_KEY: "doc", LIVE_KEY: "khoa-ti-so", FOOTBALL_DATA_ORG_KEY: "khoa-nguon" }));
  assert.deepEqual(run, { due: 1, asked: true, sent: 1, changed: 1 });
  assert.deepEqual(calls.map((c) => c.url.host), ["db.vi-du.test", "api.football-data.org", "db.vi-du.test"]);
  assert.deepEqual(JSON.parse(String(calls[2]!.init.body)), { p_key: "khoa-ti-so", p_source: "football-data-org", p_rows: [{ key: "9", status: "live", home: 0, away: 1 }] });
  const said = calls.map((c) => c.url + JSON.stringify(c.init.headers) + String(c.init.body));
  assert.deepEqual(said.map((s) => [s.includes("khoa-nguon"), s.includes("khoa-ti-so")]), [[false, false], [true, false], [false, true]]);
});
