import { COMPETITIONS } from "./ingest-football.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLeagueRules, rankTeams } from "../../packages/engine/rules/league.ts";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { forecastSeasons, weeklyCutoffs, type ForecastRow, type ForecastStore, type RatingRow, type StakeRow, type Summary } from "./forecast-season.ts";
import type { DbMatch } from "./predict-matches.ts";

/** Các bài thử chạy với một giải; nhiều giải có bài riêng. */
const ONE = COMPETITIONS.slice(0, 1);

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

function setup(fail = false, stakesTable = true, summaryTable = true) {
  let id = 0;
  const matches: DbMatch[] = TEAMS.flatMap((h) => TEAMS.filter((a) => a !== h).map((a) => {
    const done = ++id <= 40;
    return { id, home_team_id: h, away_team_id: a, kickoff_at: new Date(Date.UTC(2026, 7, 1) + id * 3_600_000 * 30).toISOString(), status: done ? "finished" : "scheduled", home_score: done ? (h < a ? 2 : 0) : null, away_score: done ? (h < a ? 0 : 2) : null };
  }));
  const state = { runs: [] as { inputs_hash: string; seed: number; rows: ForecastRow[]; as_of: string | null }[], calls: 0, jobs: [] as string[], stakes: [] as (StakeRow & { hash: string })[],
    summaries: new Map<string, Summary>(), ratings: [] as { as_of: string; rows: RatingRow[] }[] };
  const store: ForecastStore = {
    startJob: async () => state.jobs.push("") - 1,
    finishJob: async (i, r) => void (state.jobs[i] = r.error ?? "ok"),
    seasonId: async () => 7,
    matches: async () => matches,
    teamKeys: async () => new Map(TEAMS.map((t) => [String(t), t])),
    primaryModel: async () => ({ id: 3, version: "thu-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111 }, per_point: 0.001, rho: -0.011 } }),
    rules: async () => RULES, openQuestionKinds: async () => [],
    runs: async () => state.runs.map((r, i) => ({ as_of: r.as_of ?? new Date(Date.UTC(2026, 11, 1) + i * 1000).toISOString(), inputs_hash: r.inputs_hash })),
    record: async (run) => void state.runs.push(run),
    stakeMatches: async (_s, _m, hash) => {
      if (!stakesTable) throw new Error("chưa có bảng");
      return [...new Set(state.stakes.filter((r) => r.hash === hash).map((r) => r.match_id))];
    },
    recordStakes: async (_s, _m, hash, rows) => {
      if (!stakesTable) throw new Error("chưa có bảng");
      state.stakes.push(...rows.map((r) => ({ ...r, hash })));
    },
    hasSummary: async (_s, _m, hash) => {
      if (!summaryTable) throw new Error("chưa có bảng tóm tắt");
      return state.summaries.has(hash);
    },
    recordSummary: async (_s, _m, hash, summary) => {
      if (!summaryTable) throw new Error("chưa có bảng tóm tắt");
      state.summaries.set(hash, summary);
    },
    ratingDates: async () => state.ratings.map((r) => r.as_of),
    recordRatings: async (_m, as_of, rows) => void state.ratings.push({ as_of, rows }),
  };
  const fetcher = (async (u: string) => (state.calls++, fail ? new Response("", { status: 500 }) : new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season"))))))) as unknown as typeof fetch;
  const run = (backfill = false) => forecastSeasons({ competitions: ONE, store, backfill, now: new Date("2026-12-01T12:00:00Z"), iterations: 300, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher }) });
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

test("nguồn trục trặc khi dự báo đang hiện đã cũ quá 24 giờ thì báo lỗi; mới trong ngày thì chỉ cảnh báo", async () => {
  const old = setup(true);
  old.state.runs.push({ inputs_hash: "cu", seed: 1, rows: [], as_of: "2026-11-29T08:00:00Z" });
  const out = await old.run();
  assert.equal(out.warnings.length, 0);
  assert.match(out.failures[0]!, /^forecast:PL: dự báo cả mùa đứng từ 2026-11-29 08:00 UTC, quá 24 giờ/);
  const fresh = setup(true);
  fresh.state.runs.push({ inputs_hash: "cu", seed: 1, rows: [], as_of: "2026-12-01T03:00:00Z" });
  assert.deepEqual((await fresh.run()).failures, []);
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

test("độ quan trọng: ghi cho trận trong mười ngày tới, bù khi thiếu, không ghi trùng", async () => {
  const s = setup();
  await s.run();
  const now = Date.parse("2026-12-01T12:00:00Z");
  const soon = s.matches.filter((m) => m.status === "scheduled" && Date.parse(m.kickoff_at) > now && Date.parse(m.kickoff_at) <= now + 10 * 86_400_000);
  assert.ok(soon.length >= 5);
  assert.deepEqual([...new Set(s.state.stakes.map((r) => r.match_id))].sort((a, b) => a - b), soon.map((m) => m.id));
  assert.equal(s.state.stakes.length, soon.length * 2 * 2, "hai đội, hai suất");
  for (const r of s.state.stakes) {
    assert.equal(r.n_home + r.n_draw + r.n_away, 300);
    const m = soon.find((x) => x.id === r.match_id)!;
    assert.ok(r.team_id === m.home_team_id || r.team_id === m.away_team_id);
    assert.equal(r.p_if_home === null, r.n_home === 0);
  }
  const before = s.state.stakes.length;
  await s.run();
  assert.equal(s.state.stakes.length, before, "đã đủ thì không tính lại");
  // Mất một phần (ví dụ migration chạy muộn): tính lại bằng cùng hạt giống, không ghi thêm lần mô phỏng.
  const kept = s.state.stakes.filter((r) => r.match_id !== soon[0]!.id);
  const lost = s.state.stakes.filter((r) => r.match_id === soon[0]!.id);
  s.state.stakes.length = 0;
  s.state.stakes.push(...kept);
  await s.run();
  assert.equal(s.state.runs.length, 1);
  assert.deepEqual(s.state.stakes.filter((r) => r.match_id === soon[0]!.id && r.kind === lost[0]!.kind && r.team_id === lost[0]!.team_id)[0], lost[0], "tính lại cho đúng con số cũ");
});

test("chưa có bảng độ quan trọng thì dự báo mùa vẫn ghi, chỉ cảnh báo", async () => {
  const s = setup(false, false);
  const out = await s.run();
  assert.equal(out.failures.length, 0);
  assert.equal(out.warnings.length, 1);
  assert.equal(s.state.runs.length, 1);
  assert.equal((await s.run()).warnings.length, 1);
  assert.equal(s.state.runs.length, 1);
});

test("tóm tắt mô phỏng và Radar Index: ghi cùng lần mô phỏng, bù khi thiếu, không ghi trùng", async () => {
  const s = setup();
  await s.run();
  const hash = s.state.runs[0]!.inputs_hash;
  const sum = s.state.summaries.get(hash)!;
  assert.equal(sum.team_ranks.length, TEAMS.length);
  for (const t of sum.team_ranks) assert.ok(Math.abs(t.ranks.reduce((a, b) => a + b, 0) - 1) < 0.01);
  assert.deepEqual(sum.rank_points.map((r) => r.rank), TEAMS);
  assert.ok(sum.rank_points[0]!.p50 > sum.rank_points[10]!.p50 && sum.rank_points[0]!.p10 <= sum.rank_points[0]!.p90);
  assert.equal(s.state.ratings.length, 1);
  assert.deepEqual(s.state.ratings[0]!.rows.map((r) => r.rank_in_competition), TEAMS);
  assert.ok(s.state.ratings[0]!.rows[0]!.rating > s.state.ratings[0]!.rows[10]!.rating);
  await s.run();
  assert.equal(s.state.ratings.length, 1, "đầu vào không đổi thì không ghi Index lần nữa");
  // Mất tóm tắt (bảng có sau lần mô phỏng): lần chạy sau bù lại bằng đúng hạt giống cũ, không ghi lần mô phỏng mới.
  s.state.summaries.clear();
  await s.run();
  assert.equal(s.state.runs.length, 1);
  assert.deepEqual(s.state.summaries.get(hash), sum);
});

test("chưa có bảng tóm tắt thì dự báo mùa vẫn được ghi, chỉ cảnh báo", async () => {
  const s = setup(false, true, false);
  const out = await s.run();
  assert.equal(s.state.runs.length, 1);
  assert.deepEqual(out.failures, []);
  assert.ok(out.warnings.some((w) => w.startsWith("summary:")));
});

test("tính lại từng tuần: mốc đã mô phỏng nhưng thiếu Index thì chỉ bù Index", async () => {
  const s = setup();
  await s.run(true);
  const runs = s.state.runs.length;
  const dates = s.state.ratings.length;
  assert.ok(dates >= runs && dates > 1, "mỗi mốc có một bộ Index");
  s.state.ratings.splice(0, 1);
  await s.run(true);
  assert.equal(s.state.runs.length, runs, "không mô phỏng lại");
  assert.equal(s.state.ratings.length, dates);
});

test("cúp liên giải: mô phỏng vòng phân hạng bằng Index chung, không ghi Index từng giải, không tính lại lịch sử", async () => {
  const cup = COMPETITIONS.find((c) => c.shared_with)!;
  const game = (id: number, round: string, home: number, away: number, done: boolean): DbMatch => ({
    id, round, home_team_id: home, away_team_id: away, kickoff_at: new Date(Date.UTC(2026, 8, 1) + id * 86_400_000).toISOString(), kickoff_confirmed: true,
    status: done ? "finished" : "scheduled", home_score: done ? (home < away ? 2 : 0) : null, away_score: done ? (home < away ? 0 : 2) : null,
  });
  // Vòng phân hạng: bốn đội, ba trận đã đá, ba trận còn lại. Một trận đấu loại đã lên lịch không được đưa vào mô phỏng.
  const cupMatches = [game(1, "1", 1, 2, true), game(2, "1", 3, 4, true), game(3, "2", 1, 3, true), game(4, "2", 2, 4, false), game(5, "3", 4, 1, false), game(6, "3", 3, 2, false), game(7, "last-16", 1, 5, false)];
  const fresh = () => ({ runs: [] as { rows: ForecastRow[]; as_of: string | null; inputs_hash: string }[], ratings: 0, stakes: 0, summaries: [] as Summary[], calls: 0 });
  const run = async (backtest: unknown, slots: unknown[], state = fresh(), moreDomestic = false, games = cupMatches, status = 200) => {
    const store: ForecastStore = {
      startJob: async () => 0, finishJob: async () => {},
      seasonId: async (_s, key) => COMPETITIONS.findIndex((c) => c.key === key) + 1,
      matches: async (id) => (COMPETITIONS[id - 1] === cup ? games : [game(id * 10, "1", 1, 2, true), ...(moreDomestic ? [game(id * 10 + 1, "2", 2, 1, true)] : [])]),
      teamKeys: async () => new Map(TEAMS.map((t) => [String(t), t])),
      primaryModel: async () => ({ id: 3, version: "thu-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111 }, per_point: 0.001, rho: -0.011 }, backtest: backtest as never }),
      rules: async () => ({ ...RULES, slots }) as never, openQuestionKinds: async () => assert.fail("chưa khai báo nhánh đấu loại thì không hỏi"),
      runs: async () => state.runs.map((r) => ({ as_of: "2026-12-01T12:00:00.000Z", inputs_hash: r.inputs_hash })) as never, record: async (r) => void state.runs.push(r as never),
      stakeMatches: async () => [], recordStakes: async () => void state.stakes++,
      hasSummary: async () => state.summaries.length > 0, recordSummary: async (_s, _m, _h, summary) => void state.summaries.push(summary),
      ratingDates: async () => (state.ratings++, []), recordRatings: async () => void state.ratings++,
    };
    const fetcher = (async (u: string) => (state.calls++, new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season")))), { status }))) as unknown as typeof fetch;
    const out = await forecastSeasons({ competitions: [cup], store, backfill: true, now: new Date("2026-12-01T12:00:00Z"), iterations: 300, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher, sleep: async () => {} }) });
    return { out, state };
  };
  const SLOTS = [{ label_key: "top8", from_rank: 1, to_rank: 1 }, { label_key: "top24", from_rank: 1, to_rank: 3 }];

  // Mô hình chưa kiểm trên trận cúp, hoặc chưa khai báo suất: không làm gì, không gọi nguồn.
  for (const off of [await run({ matches: 1 }, SLOTS), await run({ cup: { matches: 1 } }, [])]) assert.deepEqual([off.out, off.state.runs.length, off.state.calls], [{ failures: [], warnings: [] }, 0, 0]);

  const on = await run({ cup: { matches: 1 } }, SLOTS);
  assert.deepEqual(on.out, { failures: [], warnings: [] });
  // Một lần mô phỏng cho hiện tại; `backfill` không áp dụng cho cúp.
  assert.deepEqual(on.state.runs.map((r) => r.as_of), [null]);
  const rows = on.state.runs[0]!.rows;
  assert.deepEqual([...new Set(rows.map((r) => r.kind))].sort(), ["top24", "top8"]);
  // Chỉ bốn đội của vòng phân hạng; mỗi lần mô phỏng có đúng một đội đầu bảng và ba đội trong tốp ba.
  assert.deepEqual([...new Set(rows.map((r) => r.team_id))].sort(), [1, 2, 3, 4]);
  const sum = (kind: string) => Math.round(rows.filter((r) => r.kind === kind).reduce((s, r) => s + r.probability, 0) * 1000) / 1000;
  assert.deepEqual([sum("top8"), sum("top24")], [1, 3]);
  // Đội 1 thắng mọi trận trong lịch sử chung nên có cơ hội đầu bảng cao nhất; điểm dự kiến ghi ở suất đầu tiên.
  const top = rows.filter((r) => r.kind === "top8").sort((a, b) => b.probability - a.probability)[0]!;
  assert.equal(top.team_id, 1);
  assert.ok((top.cause as { mean_points: number }).mean_points > 6);
  // Không đụng tới bảng Index từng giải, không tính độ quan trọng; có tóm tắt hạng.
  assert.deepEqual([on.state.ratings, on.state.stakes, on.state.summaries.length], [0, 0, 1]);
  // Chạy lại khi không có gì đổi: không ghi thêm. Có kết quả mới ở giải quốc nội: Index chung đổi nên phải mô phỏng lại.
  await run({ cup: { matches: 1 } }, SLOTS, on.state);
  assert.equal(on.state.runs.length, 1);
  await run({ cup: { matches: 1 } }, SLOTS, on.state, true);
  assert.equal(on.state.runs.length, 2);

  // Đội 50 có trong lịch vòng phân hạng nhưng chưa đá trận nào ở mọi giải: vẫn mô phỏng, đội đó cũng có cơ hội.
  const newcomer = await run({ cup: { matches: 1 } }, SLOTS, fresh(), false, [...cupMatches, game(8, "4", 50, 2, false)]);
  assert.deepEqual([newcomer.out, newcomer.state.runs.length], [{ failures: [], warnings: [] }, 1]);
  assert.deepEqual([...new Set(newcomer.state.runs[0]!.rows.map((r) => r.team_id))].sort((a, b) => a - b), [1, 2, 3, 4, 50]);

  // Nguồn trục trặc: cùng luật với giải quốc nội, chỉ cảnh báo để lượt nạp không báo đỏ; lỗi khác vẫn là lỗi.
  const down = await run({ cup: { matches: 1 } }, SLOTS, fresh(), false, cupMatches, 500);
  assert.deepEqual([down.out, down.state.runs.length], [{ failures: [], warnings: ["forecast:CL: football-data.org trả 500"] }, 0]);
});

test("cúp có nhánh đấu loại: mô phỏng tới ngôi vô địch, dùng cặp đấu thật khi có, bỏ câu hỏi đã chốt, dừng sau chung kết", async () => {
  const cup = COMPETITIONS.find((c) => c.shared_with)!;
  const T = Array.from({ length: 36 }, (_, k) => k + 1);
  let id = 0;
  const game = (round: string, home: number, away: number, day: number, score: [number, number] | null): DbMatch => ({
    id: ++id, round, home_team_id: home, away_team_id: away, kickoff_at: new Date(Date.UTC(2026, 8, day)).toISOString(), status: score ? "finished" : "scheduled", home_score: score?.[0] ?? null, away_score: score?.[1] ?? null });
  const CUP_RULES = { ...RULES, tiebreakers: ["points", "goal_diff", "goals_for", "away_goals", "wins", "away_wins", "opponent_points", "opponent_goal_diff", "opponent_goals_for"] };
  const phase = Array.from({ length: 8 }, (_, r) => T.slice(0, 18).map((h, k) => { const a = 19 + ((k + r) % 18); return game(String(r + 1), h, a, 1 + r, [(h * 7 + r * 5 + k * k) % 6, (a * 3 + r * r + k * r) % 5]); })).flat();
  let matches: DbMatch[] = phase.map((m, k) => (k >= 126 ? { ...m, status: "scheduled", home_score: null, away_score: null } : m));
  let openKinds = ["title", "final", "semi", "quarter", "last16", "top8", "top24"];
  const runs: { rows: ForecastRow[] }[] = [];
  const store: ForecastStore = {
    startJob: async () => 0, finishJob: async () => {}, seasonId: async (_s, key) => COMPETITIONS.findIndex((c) => c.key === key) + 1,
    matches: async (sid) => (COMPETITIONS[sid - 1] === cup ? matches : [game("1", 101, 102, 1, [1, 0])]), teamKeys: async () => new Map(),
    primaryModel: async () => ({ id: 3, version: "thu-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 90 }, per_point: 0.001, rho: 0 }, backtest: { cup: { matches: 1 } } as never }),
    rules: async () => ({ ...CUP_RULES, slots: [{ label_key: "top8", from_rank: 1, to_rank: 8 }, { label_key: "top24", from_rank: 1, to_rank: 24 }], knockout: { stages: { title: 1 } } }) as never,
    openQuestionKinds: async () => openKinds,
    runs: async () => [], record: async (r) => void runs.push(r), stakeMatches: async () => [], recordStakes: async () => {}, hasSummary: async () => true, recordSummary: async () => {}, ratingDates: async () => [], recordRatings: async () => assert.fail("cúp không ghi Index riêng"),
  };
  const run = async () => {
    const before = runs.length;
    const out = await forecastSeasons({ competitions: [cup], store, now: new Date("2027-01-01T00:00:00Z"), iterations: 200, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: (async (u: string) => new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season")))))) as unknown as typeof fetch }) });
    assert.deepEqual(out, { failures: [], warnings: [] });
    const rows = runs.slice(before).flatMap((r) => r.rows);
    return { rows, sum: (kind: string) => Math.round(rows.filter((x) => x.kind === kind).reduce((s, x) => s + x.probability, 0) * 1000) / 1000, p: (kind: string, team: number) => rows.find((x) => x.kind === kind && x.team_id === team)?.probability };
  };
  const early = await run();
  assert.deepEqual(["top8", "top24", "last16", "quarter", "semi", "final", "title"].map(early.sum), [8, 24, 16, 8, 4, 2, 1]);

  // Vòng phân hạng xong, câu hỏi tốp 8 và tốp 24 đã chốt; hạng thật lấy từ chính bảng.
  matches = phase; openKinds = openKinds.slice(0, 5);
  const groups = rankTeams(T, phase.map((m) => ({ home_team_id: m.home_team_id, away_team_id: m.away_team_id, home_score: m.home_score!, away_score: m.away_score! })), parseLeagueRules(CUP_RULES));
  assert.equal(groups.length, 36, "dữ liệu thử phải cho thứ hạng không trùng");
  const order = groups.flat().map((r) => r.team_id);
  const at = (rank: number) => order[rank - 1]!;
  matches = [...phase, game("playoffs", at(24), at(9), 20, [3, 0]), game("playoffs", at(9), at(24), 27, [0, 0])];
  const ko = await run();
  assert.deepEqual([...new Set(ko.rows.map((r) => r.kind))].sort(), ["final", "last16", "quarter", "semi", "title"]);
  assert.deepEqual([ko.p("last16", at(24)), ko.p("last16", at(9)), ko.p("last16", at(1)), ko.sum("title")], [1, 0, 1, 1]);

  matches = [...matches, game("final", at(1), at(2), 60, [1, 0])];
  assert.equal((await run()).rows.length, 0, "đã có nhà vô địch thì không mô phỏng nữa");
});

test("giải thích thay đổi: ghi cùng lần mô phỏng, khớp con số đã ghi ở mốc cũ; bảng mô phỏng không đổi vì có giải thích", async () => {
  const s = setup();
  const all = s.matches.map((m) => ({ ...m }));
  const until = (cut: string) => s.matches.forEach((m, i) => Object.assign(m, all[i], Date.parse(m.kickoff_at) + 7_200_000 <= Date.parse(cut) ? { status: "finished", home_score: m.home_team_id < m.away_team_id ? 0 : 3, away_score: 1 } : { status: "scheduled", home_score: null, away_score: null }));
  const old = "2026-11-23T12:00:00Z";
  until(old);
  await s.run();
  s.state.runs[0]!.as_of = old;
  until("2026-12-01T12:00:00Z");
  assert.deepEqual(await s.run(), { failures: [], warnings: [] });
  type Cause = { mean_points?: number; moved?: { since: string; own: number; others: number } } | null;
  const [was, is] = s.state.runs.map((r) => r.rows);
  const moved = is!.filter((r) => (r.cause as Cause)?.moved);
  assert.ok(moved.length > 0, "dữ liệu thử phải có đội đổi đáng kể");
  for (const r of moved) {
    const m = (r.cause as Cause)!.moved!;
    assert.equal(m.since, old);
    const change = r.probability - was!.find((x) => x.kind === r.kind && x.team_id === r.team_id)!.probability;
    assert.ok(Math.abs(m.own + m.others - change) < 2e-4, `${m.own} + ${m.others} khác ${change}`);
  }
  assert.ok(is!.filter((r) => r.kind === "title").every((r) => typeof (r.cause as Cause)?.mean_points === "number"));
  const plain = setup();
  plain.matches.forEach((m, i) => Object.assign(m, s.matches[i]));
  await plain.run();
  assert.deepEqual(plain.state.runs[0]!.rows.map((r) => r.probability), is!.map((r) => r.probability));
});
