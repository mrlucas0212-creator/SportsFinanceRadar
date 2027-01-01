import assert from "node:assert/strict";
import { test } from "node:test";
import { createHighlightly } from "../ingest/highlightly/client.ts";
import { runBoard } from "./board.ts";
import worker, { HALF, HALF_WAIT } from "./index.ts";

// Trận và con số là giả, theo đúng dạng nguồn trả.
const team = (id: number) => ({ id, name: `Đội ${id}` });
const match = (id: number, description: string, current: string | null, clock: number | null = null) => ({ id, date: "2027-01-02T15:00:00.000Z", state: { clock, description, score: { current } }, homeTeam: team(1), awayTeam: team(2) });
const ENV = { SUPABASE_URL: "https://db.vi-du.test", SUPABASE_ANON_KEY: "doc", LIVE_KEY: "khoa-ti-so", FOOTBALL_DATA_ORG_KEY: "a", HIGHLIGHTLY_KEY: "khoa-nguon" };

test("bảng cả giải: trận chưa đá thì bỏ, trạng thái lạ thì nhả quyền", async () => {
  const source = createHighlightly({ api_key: "x", acquire: async () => {}, fetch: async () => Response.json({ data: [match(1, "First half", "1 - 0", 37), match(2, "Not started", "0 - 0"), match(3, "Half time", "0 - 2", 45), match(4, "Extra time", "1 - 1", 95)] }) });
  assert.deepEqual(await source.board("33973", "2027-01-02"), [
    { key: "1", phase: "live", home: 1, away: 0, clock: 37 }, { key: "3", phase: "halftime", home: 0, away: 2, clock: 45 }, { key: "4", phase: null, home: null, away: null, clock: 95 }]);
});

test("một giải hỏng thì giải khác vẫn ghi; cơ sở dữ liệu chưa có hàm thì không ném lỗi", async () => {
  const row = { key: "1", phase: "live", home: 1, away: 0, clock: 3 } as const, sent: unknown[] = [];
  const next = async () => [{ league: "a", day: "d" }, { league: "b", day: "d" }];
  const run = await runBoard({ next, ask: async (l) => { if (l === "a") throw new Error("hỏng"); return [row]; }, save: async (r) => { sent.push(...r); return 1; } });
  assert.deepEqual([run, sent], [{ leagues: 2, rows: 1, changed: 1, error: "hỏng" }, [row]]);
  assert.equal((await runBoard({ next: async () => { throw new Error("404"); }, ask: async () => [], save: async () => 0 })).error, "404");
});

test("lượt giữa phút chỉ hỏi nguồn nhanh, không tốn hạn của football-data.org; khoá không đi nhầm chỗ", async (t) => {
  const calls: string[] = [];
  t.mock.method(console, "log", () => {});
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit = {}) => {
    const said = JSON.stringify(init.headers) + String(init.body);
    assert.deepEqual([said.includes("khoa-nguon"), said.includes("khoa-ti-so")], url.includes("highlightly") ? [true, false] : [false, true]);
    calls.push(new URL(url).pathname.split("/").pop()!);
    return Response.json(url.includes("board_next") ? [{ league: "33973", day: "2027-01-02" }] : url.includes("highlightly") ? { data: [match(1, "First half", "1 - 0", 37)] } : url.includes("detail_next") ? null : 1);
  });
  const waits: number[] = [], real = globalThis.setTimeout;
  t.mock.method(globalThis, "setTimeout", ((done: () => void, ms: number) => { waits.push(ms); return real(done, 0); }) as never);
  await worker.scheduled({ cron: HALF }, ENV);
  assert.equal(waits[0], HALF_WAIT, "đợi từ lúc được gọi, dù Cloudflare gọi trễ");
  assert.deepEqual(calls, ["board_next", "matches", "board_save", "detail_next"]);
});
