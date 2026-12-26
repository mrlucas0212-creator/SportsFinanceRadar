import { COMPETITIONS } from "./ingest-football.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { fillExpectations, walkForward, type ExpectationRow, type ExpectStore } from "./expectations.ts";
import type { DbMatch } from "./predict-matches.ts";

/** Các bài thử chạy với một giải; nhiều giải có bài riêng. */
const ONE = COMPETITIONS.slice(0, 1);

// Đội, tỉ số, tham số đều là giả.
const TEAMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const PARAMS = { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111 }, per_point: 0.001, rho: -0.011 };
const past = [{ team_ids: TEAMS, start: "2025-08-01T00:00:00Z", matches: TEAMS.flatMap((h, i) => TEAMS.filter((a) => a !== h).map((a, j) => ({
  match_id: -(i * 20 + j + 1), kickoff_at: `2025-09-${String(1 + i).padStart(2, "0")}T${10 + j}:00:00Z`, home_team_id: h, away_team_id: a, home_score: h < a ? 2 : 0, away_score: h < a ? 0 : 2, neutral: false }))) }];
const match = (id: number, home: number, away: number, at: string, score: [number, number] | null): DbMatch => ({ id, home_team_id: home, away_team_id: away, kickoff_at: at, status: score ? "finished" : "scheduled", home_score: score?.[0] ?? null, away_score: score?.[1] ?? null });

test("đi từng ngày: trận trong ngày không thấy nhau, kết quả về sau không đổi con số của ngày trước", () => {
  const all = [match(1, 1, 11, "2026-08-15T12:00:00Z", [0, 3]), match(2, 1, 10, "2026-08-15T17:00:00Z", [1, 0]), match(3, 11, 1, "2026-08-22T12:00:00Z", [2, 0]), match(4, 2, 3, "2026-08-29T12:00:00Z", null)];
  const rows = walkForward(past, all, PARAMS, new Set([1, 2, 3, 4]));
  assert.deepEqual(rows.map((r) => r.match_id), [1, 2, 3], "trận chưa đá không có dòng");
  for (const r of rows) assert.ok(Math.abs(r.p_home + r.p_draw + r.p_away - 1) < 1e-9);
  const [first, second, third] = rows as [ExpectationRow, ExpectationRow, ExpectationRow];
  assert.ok(first.p_home > 0.6, "đội 1 mạnh nhất mùa trước, đá sân nhà với đội yếu nhất");
  assert.equal(first.home_rating, second.home_rating, "trận 12 giờ không ảnh hưởng trận 17 giờ cùng ngày");
  assert.ok(third.away_rating < first.home_rating, "thua sốc ngày 15 làm Index giảm trước trận ngày 22");
  // Bỏ kết quả ngày 22 đi thì con số của ngày 15 vẫn y nguyên.
  assert.deepEqual(walkForward(past, all.slice(0, 2), PARAMS, new Set([1, 2])), rows.slice(0, 2));
  assert.deepEqual(walkForward(past, all, PARAMS, new Set([3])), [third]);
});

function setup(table = true) {
  const matches = [match(1, 1, 11, "2026-08-15T12:00:00Z", [0, 3]), match(2, 2, 3, "2026-08-22T12:00:00Z", [1, 1]), match(3, 4, 5, "2026-08-29T12:00:00Z", null)];
  const state = { rows: [] as ExpectationRow[], calls: 0, jobs: [] as string[] };
  const store: ExpectStore = {
    startJob: async () => state.jobs.push("") - 1,
    finishJob: async (i, r) => void (state.jobs[i] = r.error ?? "ok"),
    seasonId: async () => 7, matches: async () => matches,
    teamKeys: async () => new Map(TEAMS.map((t) => [String(t), t])),
    primaryModel: async () => ({ id: 3, version: "thu-1", params: PARAMS }),
    expected: async () => {
      if (!table) throw new Error("chưa có bảng");
      return state.rows.map((r) => r.match_id);
    },
    recordExpectations: async (_m, rows) => void state.rows.push(...rows),
  };
  const season = (year: number) => ({ matches: past[0]!.matches.map((m, k) => ({ id: year * 1000 + k, utcDate: m.kickoff_at.replace("2025", String(year)), status: "FINISHED", matchday: 1,
    competition: { id: 2021, name: "G" }, season: { startDate: `${year}-08-01` }, homeTeam: { id: m.home_team_id, name: "H" }, awayTeam: { id: m.away_team_id, name: "A" },
    score: { duration: "REGULAR", fullTime: { home: m.home_score, away: m.away_score } } })) });
  const fetcher = (async (u: string) => (state.calls++, new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season"))))))) as unknown as typeof fetch;
  const run = () => fillExpectations({ competitions: ONE, store, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher }) });
  return { run, state, matches };
}

test("bù xác suất tính lại: chỉ trận đã đá còn thiếu; đủ rồi thì không gọi nguồn", async () => {
  const s = setup();
  assert.deepEqual(await s.run(), { failures: [], warnings: [] });
  assert.deepEqual(s.state.rows.map((r) => r.match_id), [1, 2]);
  const calls = s.state.calls;
  await s.run();
  assert.equal(s.state.calls, calls, "không còn gì thiếu thì không hỏi nguồn");
  Object.assign(s.matches[2]!, { status: "finished", home_score: 2, away_score: 2 });
  await s.run();
  assert.deepEqual(s.state.rows.map((r) => r.match_id), [1, 2, 3]);
  assert.deepEqual(s.state.jobs, ["ok", "ok"]);
});

test("chưa có bảng thì chỉ cảnh báo", async () => {
  const out = await setup(false).run();
  assert.deepEqual(out.failures, []);
  assert.match(out.warnings[0]!, /^expect:/);
});
