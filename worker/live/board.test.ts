import assert from "node:assert/strict";
import { test } from "node:test";
import { createHighlightly } from "../ingest/highlightly/client.ts";
import { runBoard } from "./board.ts";
import worker, { HALF_MINUTE } from "./index.ts";

// Trận và con số là giả, theo đúng dạng nguồn trả.
const team = (id: number) => ({ id, name: `Đội ${id}` });
const match = (id: number, description: string, current: string | null, clock: number | null = null) => ({ id, date: "2027-01-02T15:00:00.000Z", state: { clock, description, score: { current } }, homeTeam: team(1), awayTeam: team(2) });
const ENV = { SUPABASE_URL: "https://db.vi-du.test", SUPABASE_ANON_KEY: "doc", LIVE_KEY: "khoa-ti-so", FOOTBALL_DATA_ORG_KEY: "a", HIGHLIGHTLY_KEY: "khoa-nguon" };

test("bảng cả giải: trận chưa đá thì bỏ, trạng thái lạ thì nhả quyền", async () => {
  const source = createHighlightly({ api_key: "x", acquire: async () => {}, fetch: async () => Response.json({ data: [match(1, "First half", "1 - 0", 37), match(2, "Not started", "0 - 0"), match(3, "Half time", "0 - 2", 45), match(4, "Extra time", "1 - 1", 95), match(5, "Finished", "2 - 0", 90)] }) });
  assert.deepEqual(await source.board("33973", "2027-01-02"), [
    { key: "1", phase: "live", home: 1, away: 0, clock: 37, done: false }, { key: "3", phase: "halftime", home: 0, away: 2, clock: 45, done: false }, { key: "4", phase: null, home: null, away: null, clock: 95, done: false }, { key: "5", phase: "live", home: 2, away: 0, clock: 90, done: true }]);
});

test("một giải hỏng thì giải khác vẫn ghi; cơ sở dữ liệu chưa có hàm thì không ném lỗi", async () => {
  const row = { key: "1", phase: "live", home: 1, away: 0, clock: 3, done: false } as const, sent: unknown[] = [];
  const next = async () => [{ league: "a", day: "d" }, { league: "b", day: "d" }];
  const run = await runBoard({ next, ask: async (l) => { if (l === "a") throw new Error("hỏng"); return [row]; }, save: async (r) => { sent.push(...r); return 1; } });
  assert.deepEqual([run, sent], [{ leagues: 2, rows: 1, changed: 1, error: "hỏng" }, [row]]);
  assert.equal((await runBoard({ next: async () => { throw new Error("404"); }, ask: async () => [], save: async () => 0 })).error, "404");
});

/** Giả lập mạng: `leagues` giải cần hỏi bảng, `jobs` việc chi tiết luôn có sẵn. Trả tên các lời gọi và các lần chờ. */
function fake(t: { mock: typeof import("node:test").mock }, { due, leagues, jobs }: { due: number; leagues: number; jobs: boolean }) {
  const calls: string[] = [], waits: number[] = [], real = globalThis.setTimeout;
  t.mock.method(console, "log", () => {});
  t.mock.method(globalThis, "setTimeout", ((done: () => void, ms: number) => { waits.push(ms); return real(done, 0); }) as never);
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit = {}) => {
    const said = JSON.stringify(init.headers) + String(init.body), fast = url.includes("highlightly"), host = new URL(url).host;
    if (!host.startsWith("api.football")) assert.equal(said.includes("khoa-nguon"), fast, "khoá nguồn đi nhầm chỗ");
    if (host !== "db.vi-du.test") assert.equal(said.includes("khoa-ti-so"), false, "khoá tỉ số đi nhầm chỗ");
    const name = host.startsWith("api.football") ? "nguồn chính" : new URL(url).pathname.replace(/^.*\/(rpc\/)?/, "");
    calls.push(fast ? "nguồn nhanh" : name);
    if (name === "nguồn chính") return Response.json({ matches: [] });
    if (fast) return Response.json(url.includes("leagueId") ? { data: [match(1, "First half", "1 - 0", 37)] } : [{ ...match(1, "First half", "1 - 0", 37), events: [] }]);
    if (name === "matches") return Response.json(Array.from({ length: due }, (_, id) => ({ id })));
    if (name === "board_next") return Response.json(Array.from({ length: leagues }, (_, i) => ({ league: String(i + 1), day: "2027-01-02" })));
    return Response.json(name === "detail_next" ? (jobs ? { kind: "detail", match_id: 7, key: "1", league: "1", day: "2027-01-02", used: 1 } : null) : 1);
  });
  return { calls, waits };
}

test("một lần gọi làm hai lượt cách nhau nửa phút; lượt sau không hỏi lại nguồn chính", async (t) => {
  const { calls, waits } = fake(t, { due: 2, leagues: 1, jobs: false });
  await worker.scheduled({}, ENV);
  const pass = ["board_next", "nguồn nhanh", "board_save", "detail_next"];
  assert.deepEqual(calls, ["matches", "nguồn chính", ...pass, ...pass]);
  assert.ok(waits.some((ms) => ms > HALF_MINUTE - 2_000 && ms <= HALF_MINUTE), String(waits));
});

test("không có trận trong giờ thì chỉ một lượt, không chờ", async (t) => {
  const { calls, waits } = fake(t, { due: 0, leagues: 0, jobs: false });
  await worker.scheduled({}, ENV);
  assert.deepEqual([calls, waits.filter((ms) => ms > 1_000)], [["matches", "board_next", "detail_next"], []]);
});

test("ngày đông nhất vẫn không quá năm mươi lời gọi mỗi lần chạy, và lượt sau luôn còn phần cho bảng tỉ số", async (t) => {
  for (const leagues of [0, 1, 4, 8]) {
    t.mock.restoreAll();
    const { calls } = fake(t, { due: 40, leagues, jobs: true });
    await worker.scheduled({}, ENV);
    assert.ok(calls.length <= 50, `${leagues} giải: ${calls.length} lời gọi`);
    assert.equal(calls.filter((c) => c === "board_next").length, 2);
    assert.equal(calls.filter((c) => c === "board_save").length, leagues > 0 ? 2 : 0);
  }
});
