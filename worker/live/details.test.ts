import assert from "node:assert/strict";
import { test } from "node:test";
import { createHighlightly, liveOf, mapDetail, mapLineups, minute } from "../ingest/highlightly/client.ts";
import { runDetails, type Job } from "./details.ts";
import { detailDeps } from "./index.ts";

// Trận, cầu thủ và con số là giả, theo đúng dạng nguồn trả.
const team = (id: number, shots: object[] = []) => ({ id, name: `Đội ${id}`, shots });
const raw = (time: string, type: string, id: number, over = {}) => ({ team: { id }, time, type, player: "A. Một", playerId: 11, assist: null, substituted: null, assistingPlayerId: null, ...over });
const stat = (id: number, o: Record<string, number>) => ({ team: { id }, statistics: Object.entries(o).map(([displayName, value]) => ({ displayName, value })) });
const MATCH = {
  id: 5001, date: "2026-12-28T18:00:00.000Z", state: { clock: 63 },
  homeTeam: team(1, [{ time: "45+2'", outcome: "Goal", goalTarget: "High Left", playerName: "A. Một" }, { time: "9'", outcome: "Lạ", goalTarget: null }]), awayTeam: team(2, [{ time: "12'", outcome: "Missed", goalTarget: null, playerName: "B" }]),
  events: [raw("45+2", "Goal", 1, { assist: "C. Ba", assistingPlayerId: 13 }), raw("60", "Substitution", 2, { substituted: "D. Tư", assistingPlayerId: 14 }), raw("61", "Loại mới", 1), raw("62", "Goal", 99), raw("", "Goal", 1)],
  statistics: [stat(1, { Possession: 0.333, "Shots on target": 2, "Shots off target": 1, "Blocked shots": 0, "Total passes": 200, "Successful passes": 150, "Expected Goals": 0.5 }), stat(2, { Possession: 0.667, "Shots on target": 3, "Shots off target": 1, "Total passes": 400, "Successful passes": 360 })],
};

test("đổi dữ liệu nguồn: loại lạ, đội lạ, phút trống bị bỏ; chỉ số thiếu một bên thì không hiện", () => {
  const d = mapDetail(MATCH);
  assert.deepEqual(d.events, [{ m: 45, x: 2, t: "goal", s: "home", p: "A. Một", q: "C. Ba", pi: 11, qi: 13 }, { m: 60, x: 0, t: "sub", s: "away", p: "A. Một", q: "D. Tư", pi: 11, qi: 14 }]);
  assert.deepEqual(d.shots, [{ m: 45, x: 2, s: "home", o: "goal", z: [-1, 1], p: "A. Một" }, { m: 12, x: 0, s: "away", o: "missed", z: null, p: "B" }]);
  assert.deepEqual(d.stats, { possession: [33, 67], on: [2, 3], passes: [200, 400], accuracy: [75, 90] });
  assert.equal(d.clock, 63);
  assert.deepEqual([minute("90+3"), minute("80'"), minute("130"), minute("nghỉ")], [{ m: 90, x: 3 }, { m: 80, x: 0 }, null, null]);
});

const side = (n: number) => ({ formation: "4-4-2", initialLineup: [[{ id: 1, name: "Thủ môn", number: 1 }], Array.from({ length: n - 1 }, (_, i) => ({ id: i + 2, name: `C${i}`, number: i + 2 }))], substitutes: [] });
test("đội hình chỉ nhận khi đủ mười một người cả hai bên", () => {
  assert.equal(mapLineups({ homeTeam: side(11), awayTeam: side(10) }), null);
  assert.equal(mapLineups({ homeTeam: side(11), awayTeam: side(11) })!.home.rows.flat().length, 11);
});

test("mỗi lượt tối đa tám việc; nguồn hỏng thì dừng và không ném lỗi", async () => {
  const job: Job = { kind: "detail", match_id: 7, key: "5001", league: "1", day: "2026-12-28", used: 9 };
  let asked = 0;
  const source = createHighlightly({ api_key: "x", acquire: async () => {}, fetch: async () => { asked++; return Response.json([MATCH]); } });
  const run = await runDetails({ next: async () => job, save: async () => 1, source });
  assert.deepEqual([asked, run.used, run.done], [8, 9, Array(8).fill("detail 7: 1")]);
  const bad = createHighlightly({ api_key: "x", acquire: async () => {}, fetch: async () => { asked++; return new Response(null, { status: 429 }); } });
  assert.deepEqual((await runDetails({ next: async () => job, save: async () => 1, source: bad })).done, ["LỖI Highlightly trả 429"]);
  assert.equal(asked, 9);
});

test("khoá Highlightly chỉ gửi tới nguồn, khoá tỉ số chỉ gửi tới cơ sở dữ liệu", async (t) => {
  const calls: { url: string; init: RequestInit }[] = [];
  let given = false;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.includes("highlightly")) return Response.json({ data: [MATCH] });
    if (url.includes("detail_save")) return Response.json(1);
    const job = given ? null : { kind: "find", match_id: null, key: null, league: "33973", day: "2026-12-28", used: 1 };
    given = true;
    return Response.json(job);
  });
  const run = await runDetails(detailDeps({ SUPABASE_URL: "https://db.vi-du.test", SUPABASE_ANON_KEY: "doc", LIVE_KEY: "khoa-ti-so", FOOTBALL_DATA_ORG_KEY: "a", HIGHLIGHTLY_KEY: "khoa-nguon" }));
  assert.deepEqual(run.done, ["find 33973: 1"]);
  assert.deepEqual(calls.map((c) => new URL(c.url).pathname), ["/rest/v1/rpc/detail_next", "/football/matches", "/rest/v1/rpc/detail_save", "/rest/v1/rpc/detail_next"]);
  assert.deepEqual(JSON.parse(String(calls[2]!.init.body)).p, [{ key: "5001", home: "1", away: "2", at: "2026-12-28T18:00:00.000Z" }]);
  assert.deepEqual(calls.map((c) => { const s = c.url + JSON.stringify(c.init.headers) + String(c.init.body); return [s.includes("khoa-nguon"), s.includes("khoa-ti-so")]; }), [[false, true], [true, false], [false, true], [false, true]]);
});

test("tỉ số lúc đang đá: chỉ nhận hai hiệp chính và giờ nghỉ, chữ lạ hay thiếu tỉ số thì để nguồn chính lo", () => {
  const of = (description: string, current: string | null = "2 - 1") => liveOf({ description, score: { current } });
  assert.deepEqual([of("First half"), of("Half time"), of("Finished")], [{ phase: "live", score: [2, 1] }, { phase: "halftime", score: [2, 1] }, { phase: "live", score: [2, 1] }]);
  assert.deepEqual([of("Extra time"), of("Penalties"), of("Finished after extra time"), of("Not started"), of("First half", null), of("First half", "2"), liveOf(undefined)], Array(7).fill(null));
  assert.deepEqual(mapDetail({ ...MATCH, state: { clock: 63, description: "Second half", score: { current: "1 - 0" } } } as never).score, [1, 0]);
});
