import { COMPETITIONS } from "./ingest-football.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { currentSeason, predictMatches, type DbMatch, type PredictionRow, type PredictStore } from "./predict-matches.ts";

/** Các bài thử chạy với một giải; nhiều giải có bài riêng. */
const ONE = COMPETITIONS.slice(0, 1);

// Đội, cầu thủ, tỉ số và tham số đều là giả.
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-24T12:00:00Z");
const TEAMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
/** Một mùa cũ của nguồn: vòng tròn hai lượt, đội số nhỏ thắng 2–0. Đội 99 đã rời giải, không có trong bảng đội của Lucas; đội 11 mới lên. */
const season = (year: number) => ({
  matches: [...TEAMS.slice(0, 10), 99].flatMap((h, i, ts) => ts.filter((a) => a !== h).map((a, j) => ({
    id: year * 1000 + i * 20 + j, utcDate: `${year}-09-${String(1 + i).padStart(2, "0")}T${String(10 + (j % 10))}:00:00Z`, status: "FINISHED", matchday: 1,
    competition: { id: 2021, name: "G" }, season: { startDate: `${year}-08-01` }, homeTeam: { id: h, name: "H" }, awayTeam: { id: a, name: "A" },
    score: { duration: "REGULAR", fullTime: { home: h < a ? 2 : 0, away: h < a ? 0 : 2 } },
  }))),
});

function setup(options: { model?: boolean; fail?: boolean; unconfirmed?: number[]; shadow?: boolean } = {}) {
  const game = (id: number, home: number, away: number, hours: number, score?: [number, number]): DbMatch => ({
    id, home_team_id: home, away_team_id: away, kickoff_at: new Date(NOW + hours * HOUR).toISOString(),
    status: score ? "finished" : "scheduled", home_score: score?.[0] ?? null, away_score: score?.[1] ?? null,
  });
  const state = { now: NOW, calls: 0, locked: [] as PredictionRow[], jobs: [] as (string | null)[], at: new Map<PredictionRow, string>() };
  const matches = [game(1, 1, 11, -200, [3, 0]), game(2, 1, 11, 20), game(3, 2, 3, 47), game(4, 4, 5, 60), game(5, 6, 7, -30)].map((m) => ({ ...m, kickoff_confirmed: !options.unconfirmed?.includes(m.id) }));
  const store: PredictStore = {
    startJob: async () => state.jobs.push(null) - 1,
    finishJob: async (id, r) => void (state.jobs[id] = r.error ?? "ok"),
    saveRaw: async () => {},
    seasonId: async () => 7,
    matches: async () => matches,
    teamKeys: async () => new Map(TEAMS.map((t) => [String(t), t])),
    locked: async (ids) => state.locked.filter((r) => ids.includes(r.match_id)).map((r) => ({ ...r, kickoff_at: state.at.get(r) })),
    primaryModel: async () => (options.model === false ? null : { id: 3, version: "thu-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111 }, per_point: 0.001, rho: -0.011 } }),
    squads: async () => [{ team_id: 1, slug: "a", name: "A", born: "1996-07-01" }, { team_id: 1, slug: "tre", name: "Trẻ", born: "2010-07-01" }, { team_id: 11, slug: "b", name: "B", born: "1990-07-01" }],
    lock: async (rows) => { state.locked.push(...rows); for (const r of rows) state.at.set(r, matches.find((m) => m.id === r.match_id)!.kickoff_at); },
    ...(options.shadow ? { shadowModels: async () => [{ id: 9, version: "bong-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111, promoted_offset: 60 }, per_point: 0.001, rho: -0.011 } }] } : {}),
  };
  const fetcher = (async (u: string) => (state.calls++, options.fail ? new Response("", { status: 500 }) : new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season"))))))) as unknown as typeof fetch;
  const move = (id: number, hours: number) => { matches.find((m) => m.id === id)!.kickoff_at = new Date(NOW + hours * HOUR).toISOString(); };
  const run = (extra: Partial<Parameters<typeof predictMatches>[0]> = {}) => predictMatches({ ...extra, competitions: ONE, store, now: () => state.now, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher }) });
  return { run, state, move, matches };
}

test("chỉ khoá trận trong 48 giờ tới, mỗi nguồn một lần", async () => {
  const s = setup();
  assert.deepEqual(await s.run(), { failures: [], warnings: [] });
  assert.deepEqual(s.state.locked.map((r) => `${r.match_id}:${r.source}`), ["2:model", "3:model", "2:mystic", "3:mystic"]);
  assert.equal(s.state.calls, 3, "ba mùa lịch sử");
  await s.run();
  assert.equal(s.state.locked.length, 4, "chạy lại không khoá thêm");
  assert.equal(s.state.calls, 3, "không còn gì để khoá thì không gọi nguồn");
});

test("xác suất cộng đúng 1 sau khi làm tròn; đội mạnh ở sân nhà được cho cửa trên", async () => {
  const s = setup();
  await s.run();
  for (const r of s.state.locked) assert.ok(Math.abs(r.p_home + r.p_draw + r.p_away - 1) < 1e-9 && String(r.p_home).length <= 8);
  const model = s.state.locked.find((r) => r.match_id === 2 && r.source === "model")!;
  assert.ok(model.p_home > 0.6 && model.model_version_id === 3);
  const reasons = model.reasons as { history: { seasons: number; matches: number }; inputs_hash: string; home: { rating: number } };
  assert.deepEqual(reasons.history, { seasons: 4, matches: 3 * 110 + 1 });
  assert.match(reasons.inputs_hash, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(reasons.home.rating));
  // Khoảng 90% khoá cùng xác suất và ôm lấy nó.
  const { range } = model.reasons as unknown as { range: { level: number; home: [number, number]; draw: [number, number]; away: [number, number] } };
  assert.equal(range.level, 90);
  for (const [p, [low, high]] of [[model.p_home, range.home], [model.p_draw, range.draw], [model.p_away, range.away]] as const) assert.ok(low - 0.001 <= p && p <= high + 0.001 && low < high);
});

test("bài đọc ngày không tính người chưa đủ 18 tuổi và không cần mô hình", async () => {
  const s = setup({ model: false });
  const out = await s.run();
  assert.match(out.warnings[0]!, /chưa có mô hình/);
  assert.deepEqual(s.state.locked.map((r) => r.source), ["mystic", "mystic"]);
  const reading = s.state.locked[0]!;
  assert.equal(reading.model_version_id, null);
  assert.ok(!JSON.stringify(reading.reasons).includes("tre"));
  assert.equal((reading.reasons as { home: { counted: number } }).home.counted, 1);
});

test("nguồn lỗi: còn xa giờ đá thì cảnh báo, sát giờ thì báo đỏ; không khoá nửa chừng", async () => {
  const s = setup({ fail: true });
  s.state.now -= 10 * HOUR; // trận gần nhất còn 30 giờ
  let out = await s.run();
  assert.deepEqual([out.failures.length, out.warnings.length], [0, 1]);
  s.state.now += 20 * HOUR; // còn 10 giờ
  out = await s.run();
  assert.equal(out.failures.length, 1);
  assert.equal(s.state.locked.length, 0);
  assert.ok(s.state.jobs.every((j) => j !== null && j !== "ok"));
});

test("trận chưa chốt giờ không được khoá, dù giờ tạm rơi vào 48 giờ tới", async () => {
  const s = setup({ unconfirmed: [3] });
  assert.deepEqual(await s.run(), { failures: [], warnings: [] });
  assert.deepEqual(s.state.locked.map((r) => `${r.match_id}:${r.source}`), ["2:model", "2:mystic"]);
});

test("cúp liên giải: Index chung với các giải quốc nội, chỉ khoá khi mô hình đã kiểm trên trận cúp", async () => {
  const cup = COMPETITIONS.find((c) => c.shared_with)!;
  const game = (id: number, home: number, away: number, hours: number, score?: [number, number]): DbMatch => ({
    id, home_team_id: home, away_team_id: away, kickoff_at: new Date(NOW + hours * HOUR).toISOString(), kickoff_confirmed: true,
    status: score ? "finished" : "scheduled", home_score: score?.[0] ?? null, away_score: score?.[1] ?? null,
  });
  const run = async (backtest: unknown, away = 2) => {
    const locked: PredictionRow[] = [];
    const asked: string[] = [];
    const store: PredictStore = {
      startJob: async () => 0, finishJob: async () => {}, saveRaw: async () => {},
      seasonId: async (_s, key) => COMPETITIONS.findIndex((c) => c.key === key) + 1,
      // Mùa này: mỗi giải quốc nội một trận đã đá; cúp có một trận đã đá và một trận sắp đá giữa đội 1 và đội `away`.
      matches: async (id) => (COMPETITIONS[id - 1] === cup ? [game(900, 1, 3, -100, [1, 0]), game(901, 1, away, 20)] : [game(id * 10, 1, 2, -50 - id, [2, 0])]),
      teamKeys: async () => new Map(TEAMS.map((t) => [String(t), t])),
      locked: async () => [],
      primaryModel: async () => ({ id: 3, version: "thu-1", params: { index: { mean: 1000, initial_sd: 200, min_sd: 60, drift_per_day: 7, home_advantage: 111 }, per_point: 0.001, rho: -0.011 }, backtest: backtest as never }),
      squads: async () => [{ team_id: 1, slug: "a", name: "A", born: "1996-07-01" }],
      lock: async (rows) => void locked.push(...rows),
    };
    const fetcher = (async (u: string) => (asked.push(new URL(u).pathname.split("/")[3]!), new Response(JSON.stringify(season(Number(new URL(u).searchParams.get("season"))))))) as unknown as typeof fetch;
    const out = await predictMatches({ competitions: [cup], store, now: () => NOW, log: () => {}, provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: fetcher }) });
    return { out, locked, asked };
  };

  // Chưa có kết quả kiểm lại cho cúp: không khoá, không gọi nguồn, không báo gì.
  const off = await run({ matches: 10 });
  assert.deepEqual([off.out, off.locked, off.asked], [{ failures: [], warnings: [] }, [], []]);

  const on = await run({ matches: 10, cup: { matches: 5 } });
  assert.deepEqual(on.out, { failures: [], warnings: [] });
  // Chỉ mô hình, không có bài đọc ngày.
  assert.deepEqual(on.locked.map((r) => `${r.match_id}:${r.source}`), ["901:model"]);
  // Ba mùa cũ của năm giải và của cúp.
  assert.deepEqual([...new Set(on.asked)].sort(), ["BL1", "CL", "FL1", "PD", "PL", "SA"]);
  assert.equal(on.asked.length, 18);
  const reasons = on.locked[0]!.reasons as { home: { rating: number }; away: { rating: number }; shared: { leagues: number; cup_matches: number }; history: { seasons: number; matches: number } };
  assert.ok(!("range" in reasons), "khoảng 90% chưa kiểm cho cúp liên giải thì không ghi");
  assert.deepEqual(reasons.shared, { leagues: 5, cup_matches: 3 * 110 + 1 });
  assert.equal(reasons.history.matches, 18 * 110 + 5 + 1);
  // Đội 1 thắng mọi trận ở mọi giải nên phải mạnh hơn đội 2.
  assert.ok(reasons.home.rating > reasons.away.rating && on.locked[0]!.p_home > 0.5);

  // Đội 50 chưa đá trận nào trong mọi giải trang có: vẫn khoá, ở mức trung bình và với độ bất định lúc đầu, không đoán mạnh hay yếu.
  const newcomer = await run({ matches: 10, cup: { matches: 5 } }, 50);
  assert.deepEqual([newcomer.out, newcomer.locked.length], [{ failures: [], warnings: [] }, 1]);
  const away = (newcomer.locked[0]!.reasons as unknown as { away: { rating: number; sd: number }; home: { sd: number } });
  assert.deepEqual([away.away.rating, away.away.sd], [1000, 200]);
  assert.ok(away.home.sd < 200);
});

test("mùa hiện tại: trận có hiệp phụ được tính theo tỉ số sau 90 phút", () => {
  const base = { kickoff_at: "2027-02-17T20:00:00Z", status: "finished", home_team_id: 1, away_team_id: 2 };
  const season = currentSeason([{ ...base, id: 1, home_score: 2, away_score: 1, extra: { score_90: { home: 1, away: 1 } } }, { ...base, id: 2, home_score: 3, away_score: 0 }]);
  assert.deepEqual(season.matches.map((m) => [m.home_score, m.away_score]), [[1, 1], [3, 0]]);
});

test("bản bóng: khoá thêm dự đoán của phiên bản đang chạy bóng trên cùng trận, mỗi phiên bản một lần", async () => {
  const s = setup({ shadow: true });
  await s.run();
  const rows = s.state.locked.filter((r) => r.source === "model");
  assert.deepEqual(rows.map((r) => `${r.match_id}:${r.model_version_id}`).sort(), ["2:3", "2:9", "3:3", "3:9"]);
  await s.run();
  assert.equal(s.state.locked.filter((r) => r.source === "model").length, 4, "chạy lại không khoá thêm");
});

test("bản bóng thêm sau khi bản chính đã khoá: chỉ khoá phần của bản bóng", async () => {
  const s = setup({ shadow: true });
  // Bản chính và bài đọc ngày đã khoá từ lượt trước.
  s.state.locked.push(...[2, 3].flatMap((id) => [{ match_id: id, source: "model", model_version_id: 3 }, { match_id: id, source: "mystic", model_version_id: null }]) as never[]);
  await s.run();
  assert.deepEqual(s.state.locked.slice(4).map((r) => `${r.match_id}:${r.source}:${r.model_version_id}`), ["2:model:9", "3:model:9"]);
});

test("đổi bản chính giữa chừng: trận đã có dự đoán chính thức của bản cũ thì không khoá lại; dòng của bản bóng không tính là chính thức", async () => {
  const s = setup({ shadow: true });
  // Trận 2: bản chính cũ (mã 1, đã nghỉ) đã khoá. Trận 3: mới chỉ có dòng của bản đang chạy bóng (mã 9).
  s.state.locked.push(...([{ match_id: 2, source: "model", model_version_id: 1 }, { match_id: 3, source: "model", model_version_id: 9 }] as never[]));
  await s.run();
  const fresh = s.state.locked.slice(2).filter((r) => r.source === "model").map((r) => `${r.match_id}:${r.model_version_id}`).sort();
  assert.deepEqual(fresh, ["2:9", "3:3"], "bản chính mới chỉ khoá trận 3; bản bóng khoá phần còn thiếu của nó");
});

test("trận dời ngày thì khoá lại cho ngày mới; xê dịch vài giờ thì giữ bản cũ", async () => {
  const s = setup();
  await s.run();
  s.move(2, 24); // từ 20 giờ sang 24 giờ
  await s.run();
  assert.equal(s.state.locked.length, 4, "xê dịch vài giờ không khoá thêm");
  s.move(2, 500);
  await s.run();
  assert.equal(s.state.locked.length, 4, "ngày mới còn xa thì chưa khoá");
  s.state.now = NOW + 460 * HOUR;
  await s.run();
  assert.deepEqual(s.state.locked.slice(4).map((r) => `${r.match_id}:${r.source}`), ["2:model", "2:mystic"]);
});

const locked = (s: ReturnType<typeof setup>) => s.state.locked.filter((r) => r.source === "model").map((r) => r.match_id).sort((a, b) => a - b);

test("nạp trận vừa hỏng: trận còn xa giờ đá đợi lượt sau, trận dưới 48 giờ vẫn khoá", async () => {
  const s = setup();
  assert.deepEqual(await s.run({ window_hours: 96, behind: new Map([["PL", NOW - 3 * HOUR]]) }), { failures: [], warnings: [] });
  assert.deepEqual(locked(s), [2, 3]);
  await s.run({ window_hours: 96 });
  assert.deepEqual(locked(s), [2, 3, 4], "lượt sau nạp được thì khoá nốt");
});

test("nguồn chết quá 24 giờ thì không khoá dự đoán mới; sát giờ đá thì báo đỏ", async () => {
  for (const last of [NOW - 25 * HOUR, null]) {
    const s = setup();
    const out = await s.run({ window_hours: 96, behind: new Map([["PL", last]]) });
    assert.equal(s.state.locked.length, 0);
    assert.ok(out.failures.length === 0 && /quá 24 giờ/.test(out.warnings[0]!));
    s.move(2, 5);
    assert.equal((await s.run({ window_hours: 96, behind: new Map([["PL", last]]) })).failures.length, 1);
  }
  const other = setup();
  await other.run({ window_hours: 96, behind: new Map([["PD", null]]) });
  assert.deepEqual(locked(other), [2, 3, 4], "giải khác hỏng thì không ảnh hưởng");
});

test("đội đang đá hoặc chưa có kết quả thì trận sau của đội đó đợi, trừ khi còn dưới 48 giờ", async () => {
  const s = setup();
  // Trận 5 (đội 6 và 7) đã quá giờ mà chưa có kết quả; trận 4 sau đó của đội 4 và 5 không liên quan.
  const waiting = s.matches.find((m) => m.id === 4)!;
  waiting.home_team_id = 6;
  await s.run({ window_hours: 96 });
  assert.deepEqual(locked(s), [2, 3]);
  Object.assign(s.matches.find((m) => m.id === 5)!, { status: "finished", home_score: 1, away_score: 0 });
  await s.run({ window_hours: 96 });
  assert.deepEqual(locked(s), [2, 3, 4]);
});

test("mùa hiện tại: tỉ số hiệp một trong cơ sở dữ liệu được đưa cho engine, trận không có thì bỏ trống", async () => {
  const { currentSeason } = await import("./predict-matches.ts");
  const base = { kickoff_at: "2026-08-21T19:00:00Z", status: "finished", home_team_id: 1, away_team_id: 2, home_score: 2, away_score: 1 };
  const season = currentSeason([{ ...base, id: 1, extra: { score_90: { home: 2, away: 1, half: { home: 0, away: 1 } } } }, { ...base, id: 2, home_team_id: 3, away_team_id: 4, extra: { score_90: { home: 2, away: 1 } } }]);
  assert.deepEqual(season.matches.map((m) => [m.home_half, m.away_half]), [[0, 1], [undefined, undefined]]);
});
