import assert from "node:assert/strict";
import { test } from "node:test";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { forecastSeasons, weeklyCutoffs, type ForecastRow, type ForecastStore } from "./forecast-season.ts";
import type { DbMatch } from "./predict-matches.ts";

// Đội, tỉ số, tham số đều là giả.
const TEAMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const season = (year: number) => ({
  matches: TEAMS.flatMap((h, i) => TEAMS.filter((a) => a !== h).map((a, j) => ({
    id: year * 1000 + i * 20 + j, utcDate: `${year}-09-${String(1 + i).padStart(2, "0")}T${String(10 + j)}:00:00Z`, status: "FINISHED", matchday: 1,
    competition: { id: 2021, name: "G" }, season: { startDate: `${year}-08-01` }, homeTeam: { id: h, name: "H" }, awayTeam: { id: a, name: "A" },
    score: { duration: "REGULAR", fullTime: { home: h < a ? 2 : 0, away: h < a ? 0 : 2 } },
  }))),
});
const RULES = { schema_version: 1, points: { win: 3, draw: 1, loss: 0 }, tiebreakers: ["points", "goal_diff", "goals_for"], deductions: [],
  slots: [{ label_key: "title", from_rank: 1, to_rank: 1 }, { label_key: "relegation", from_rank: 10, to_rank: 11 }] };

function setup(fail = false) {
  let id = 0;
  const matches: DbMatch[] = TEAMS.flatMap((h) => TEAMS.filter((a) => a !== h).map((a) => {
    const done = ++id <= 40;
    return { id, home_team_id: h, away_team_id: a, kickoff_at: new Date(Date.UTC(2026, 7, 1) + id * 3_600_000 * 30).toISOString(), status: done ? "finished" : "scheduled", home_score: done ? (h < a ? 2 : 0) : null, away_score: done ? (h < a ? 0 : 2) : null };
  }));
  const state = { runs: [] as { inputs_hash: string; seed: number; rows: ForecastRow[]; as_of: string | null }[], calls: 0, jobs: [] as string[] };
  const store: ForecastStore = {
    startJob: async () => state.jobs.push("") - 1,
    finishJob: async (i, r) => void (state.jobs[i] = r.error ?? "ok"),
    seasonId: async () => 7,
    matches: async () => matches,
    teamKeys: async () => new Map(TEAMS.map((t) => [String(t), t])),
    primaryModel: async () => ({ id: 3, version: "thu-1", params: { index: { mean: 1500, initial_sd: 100, min_sd: 30, drift_per_day: 1, home_advantage: 50 }, per_point: 0.002, rho: -0.03 } }),
    rules: async () => RULES,
    runs: async () => state.runs.map((r, i) => ({ as_of: r.as_of ?? new Date(Date.UTC(2026, 11, 1) + i * 1000).toISOString(), inputs_hash: r.inputs_hash })),
    record: async (run) => void state.runs.push(run),
  };
  const fetcher = (async (u: string) => (state.calls++, fail ? new Response("", { status: 500 }) : new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season"))))))) as unknown as typeof fetch;
  const run = (backfill = false) => forecastSeasons({ store, backfill, now: new Date("2026-12-01T12:00:00Z"), iterations: 300, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher }) });
  return { run, state, matches };
}

test("mô phỏng một lần cho mỗi bộ kết quả; có kết quả mới thì chạy lại", async () => {
  const s = setup();
  assert.deepEqual(await s.run(), { failures: [], warnings: [] });
  await s.run();
  assert.equal(s.state.runs.length, 1, "đầu vào không đổi thì không chạy lại");
  assert.equal(s.state.calls, 3);
  const next = s.matches.find((m) => m.status === "scheduled")!;
  Object.assign(next, { status: "finished", home_score: 1, away_score: 1 });
  await s.run();
  assert.equal(s.state.runs.length, 2);
  assert.notEqual(s.state.runs[0]!.inputs_hash, s.state.runs[1]!.inputs_hash);
});

test("xác suất hợp lý: mỗi suất cộng lại đúng số suất, đội mạnh nhất dễ vô địch nhất", async () => {
  const s = setup();
  await s.run();
  const { rows, seed } = s.state.runs[0]!;
  const of = (kind: string) => rows.filter((r) => r.kind === kind);
  const sum = (kind: string) => of(kind).reduce((a, r) => a + r.probability, 0);
  assert.equal(rows.length, 22);
  assert.ok(Math.abs(sum("title") - 1) < 1e-4 && Math.abs(sum("relegation") - 2) < 1e-4);
  assert.equal(of("title").sort((a, b) => b.probability - a.probability)[0]!.team_id, 1);
  assert.ok(of("relegation").find((r) => r.team_id === 11)!.probability > 0.5);
  assert.ok((of("title")[0]!.cause as { mean_points: number }).mean_points > 0 && of("relegation")[0]!.cause === null);
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 4294967295);
});

test("nguồn trục trặc là cảnh báo và không ghi gì", async () => {
  const s = setup(true);
  const out = await s.run();
  assert.deepEqual([out.failures.length, out.warnings.length], [0, 1]);
  assert.equal(s.state.runs.length, 0);
  assert.notEqual(s.state.jobs[0], "ok");
});

test("tính lại theo tuần: mỗi mốc chỉ thấy kết quả trước mốc, chạy lại không ghi trùng", async () => {
  const s = setup();
  const cuts = weeklyCutoffs(s.matches, new Date("2026-12-01T12:00:00Z"));
  assert.ok(cuts.length >= 5 && cuts.every((c) => new Date(c).getUTCDay() === 2 && c.endsWith("T00:00:00.000Z")));
  await s.run(true);
  assert.equal(s.state.runs.length, cuts.length, "mốc cuối đã trùng đầu vào với hiện tại nên không ghi thêm");
  assert.deepEqual(s.state.runs.map((r) => r.as_of), cuts);
  assert.equal(s.state.calls, 3, "các mùa trước chỉ lấy từ nguồn một lần");
  const points = (i: number) => (s.state.runs[i]!.rows.find((r) => r.kind === "title" && r.team_id === 1)!.cause as { mean_points: number }).mean_points;
  assert.notEqual(points(0), points(cuts.length - 1));
  assert.equal(new Set(s.state.runs.map((r) => r.inputs_hash)).size, cuts.length);
  await s.run(true);
  assert.equal(s.state.runs.length, cuts.length);
});
