import assert from "node:assert/strict";
import { test } from "node:test";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { COMPETITIONS } from "./ingest-football.ts";
import type { DbMatch } from "./predict-matches.ts";
import { recordSharedIndex, type SharedRow, type SharedStore } from "./shared-index.ts";

// Đội, tỉ số và tham số đều là giả.
const NOW = Date.parse("2026-12-24T12:00:00Z");
const cup = COMPETITIONS.find((c) => c.shared_with)!;
/** Một mùa cũ của nguồn: vòng tròn hai lượt giữa đội 1–10 và đội 99 (không có trong bảng đội của Lucas), đội số nhỏ thắng 2–0. */
const season = (year: number) => ({
  matches: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 99].flatMap((h, i, ts) => ts.filter((a) => a !== h).map((a, j) => ({
    id: year * 1000 + i * 20 + j, utcDate: `${year}-09-${String(1 + i).padStart(2, "0")}T${String(10 + (j % 10))}:00:00Z`, status: "FINISHED", matchday: 1,
    competition: { id: 2021, name: "G" }, season: { startDate: `${year}-08-01` }, homeTeam: { id: h, name: "H" }, awayTeam: { id: a, name: "A" },
    score: { duration: "REGULAR", fullTime: { home: h < a ? 2 : 0, away: h < a ? 0 : 2 } },
  }))),
});

function setup(backtest: unknown, last: string | null = null) {
  const state = { recorded: [] as { as_of: string; rows: SharedRow[] }[], calls: 0, jobs: [] as (string | null)[] };
  const game = (id: number, home: number, away: number): DbMatch => ({ id, home_team_id: home, away_team_id: away, kickoff_at: "2026-12-01T20:00:00Z", kickoff_confirmed: true, status: "finished", home_score: 1, away_score: 0 });
  const store: SharedStore = {
    startJob: async () => state.jobs.push(null) - 1,
    finishJob: async (id, r) => void (state.jobs[id] = r.error ?? "ok"),
    seasonId: async (_s, key) => COMPETITIONS.findIndex((c) => c.key === key) + 1,
    // Mùa này mỗi giải có một trận; đội 50 chỉ có lịch, chưa có trong lịch sử nào.
    matches: async (id) => (COMPETITIONS[id - 1] === cup ? [game(900, 1, 3), { ...game(901, 50, 2), status: "scheduled", home_score: null, away_score: null }] : [game(id * 10, 1, 2)]),
    teamKeys: async () => new Map([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => [String(t), t])),
    primaryModel: async () => ({ id: 3, version: "thu-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111 }, per_point: 0.001, rho: -0.011 }, backtest: backtest as never }),
    sharedIndexDate: async () => last,
    recordSharedIndex: async (_m, as_of, rows) => void state.recorded.push({ as_of, rows }),
  };
  const fetcher = (async (u: string) => (state.calls++, new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season"))))))) as unknown as typeof fetch;
  const run = () => recordSharedIndex({ store, now: () => NOW, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher }) });
  return { run, state };
}

test("Index chung: chụp các đội của mùa này, xếp theo điểm, bỏ đội đã rời giải và đội chưa có trận", async () => {
  const s = setup({ cup: { matches: 5 } });
  assert.deepEqual(await s.run(), { warnings: [] });
  const [shot] = s.state.recorded;
  assert.equal(shot!.as_of, "2026-12-24");
  // Mùa này chỉ có đội 1, 2, 3 đã đá; đội 50 chưa có điểm; đội 4–10 và đội ngoài (99) không còn trong mùa.
  assert.deepEqual(shot!.rows.map((r) => [r.team_id, r.rank]), [[1, 1], [2, 2], [3, 3]]);
  assert.ok(shot!.rows[0]!.rating > shot!.rows[1]!.rating && shot!.rows.every((r) => r.rating_sd > 0));
  assert.deepEqual(s.state.jobs, ["ok"]);
});

test("Index chung: không chạy khi mô hình chưa kiểm trên trận cúp, hoặc hôm nay đã chụp", async () => {
  const off = setup({ matches: 10 });
  assert.deepEqual([await off.run(), off.state.recorded, off.state.calls], [{ warnings: [] }, [], 0]);
  const done = setup({ cup: { matches: 5 } }, "2026-12-24");
  assert.deepEqual([await done.run(), done.state.recorded, done.state.calls, done.state.jobs], [{ warnings: [] }, [], 0, []]);
  const old = setup({ cup: { matches: 5 } }, "2026-12-23");
  await old.run();
  assert.equal(old.state.recorded.length, 1);
});
