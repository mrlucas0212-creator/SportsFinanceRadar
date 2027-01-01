import assert from "node:assert/strict";
import { test } from "node:test";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { COMPETITIONS, MODELLED, declared, ingestFootball, isStale, type FootballStore } from "./ingest-football.ts";

/** Các bài thử chạy với một giải; nhiều giải có bài riêng. */
const ONE = COMPETITIONS.slice(0, 1);

// Đội, cầu thủ, trận đều là giả.
const HOUR = 3_600_000;
const teams = { teams: [{ id: 1, name: "Đội Ø FC", shortName: "Ø", tla: "DOI", squad: [{ id: 5, name: "Người Một", position: "Midfield", dateOfBirth: "1999-01-02", nationality: null }] }] };
const matches = { matches: Array.from({ length: 150 }, (_, i) => ({
  id: i, utcDate: "2027-02-21T19:00:00Z", status: "TIMED", matchday: 1, competition: { id: 2021, name: "G" }, season: { startDate: "2026-08-21" },
  homeTeam: { id: 1, name: "A" }, awayTeam: { id: 2, name: "B" }, score: { duration: "REGULAR", fullTime: { home: null, away: null } },
})) };

function setup(answer: (url: string) => Response = (u) => new Response(JSON.stringify(u.includes("/teams") ? teams : matches))) {
  const state = { now: Date.parse("2027-01-10T00:00:00Z"), changed: 1, queued: 0, raws: 0, urls: [] as string[], batches: [] as number[], slugs: [] as string[], waits: 0, codes: [] as string[], codesReady: true };
  const jobs: { job: string; at: number; error?: string | null }[] = [];
  const store: FootballStore = {
    startJob: async (job) => jobs.push({ job, at: state.now }) - 1,
    finishJob: async (id, r) => void (jobs[id]!.error = r.error),
    saveRaw: async () => void state.raws++,
    lastSuccess: async (job) => jobs.filter((j) => j.job === job && j.error === null).at(-1)?.at ?? null,
    ingestSquad: async (_s, _k, squad) => (state.slugs.push(squad.team.slug, squad.players[0]!.slug), { queued: false, added: 1, changed: 0, left: 0, skipped: 0 }),
    ingestTeamCode: async (_s, key, code) => (state.codes.push(`${key}:${code}`), state.codesReady ? "saved" : null),
    ingestMatches: async (_s, rows) => (state.batches.push(rows.length), { queued: state.queued, changed: state.changed }),
  };
  const run = () =>
    ingestFootball({ competitions: ONE,
      store, now: () => state.now, log: () => {}, sleep: async () => void state.waits++,
      provider: createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: (async (u: string) => (state.urls.push(u), answer(u))) as unknown as typeof fetch }),
    });
  return { run, state, jobs };
}

test("đội hình mỗi ngày một lần, trận mỗi lần chạy và chia lô", async () => {
  const s = setup();
  assert.deepEqual(await s.run(), { failures: [], warnings: [], behind: new Map() });
  assert.deepEqual(s.state.slugs, ["doi-o", "nguoi-mot"]);
  assert.deepEqual(s.state.batches, [100, 50]);
  assert.equal(s.state.raws, 2);
  s.state.now += 3 * HOUR;
  await s.run();
  assert.equal(s.state.urls.filter((u) => u.includes("/teams")).length, 1, "chưa tới hạn thì không gọi lại đội hình");
  assert.equal(s.state.raws, 2, "lần trong ngày không giữ thêm phản hồi thô");
  s.state.now += 20 * HOUR;
  await s.run();
  assert.equal(s.state.urls.filter((u) => u.includes("/teams")).length, 2);
});

test("lỗi lần đầu thì báo đỏ; vừa thành công gần đây thì chỉ cảnh báo", async () => {
  let ok = false;
  const s = setup((u) => (ok ? new Response(JSON.stringify(u.includes("/teams") ? teams : matches)) : new Response("", { status: 500 })));
  assert.equal((await s.run()).failures.length, 2);
  assert.equal(s.state.waits, 2, "mỗi lời gọi thử lại đúng một lần");
  ok = true;
  await s.run();
  ok = false;
  s.state.now += 3 * HOUR;
  const soon = await s.run();
  assert.deepEqual([soon.failures.length, soon.warnings.length], [0, 1]);
  s.state.now += 30 * HOUR;
  const late = await s.run();
  assert.equal(late.failures.length, 1, "trận quá một ngày không cập nhật là lỗi");
  assert.deepEqual([...soon.behind], [["PL", s.state.now - 33 * HOUR]], "nạp hỏng thì cho biết lần được gần nhất");
  assert.equal(late.warnings.length, 1, "đội hình còn trong ba ngày");
});

test("bị từ chối thì không thử lại; trận có đội lạ thì báo", async () => {
  const refused = setup(() => new Response("", { status: 403 }));
  assert.equal((await refused.run()).failures.length, 2);
  assert.equal(refused.state.urls.length, 1);
  assert.equal(refused.state.waits, 0);
  const odd = setup();
  odd.state.queued = 1;
  const out = await odd.run();
  assert.match(out.failures[0]!, /chờ duyệt/);
  assert.equal(out.behind.size, 0, "các trận khác đã ghi xong nên số vẫn là số mới");
});

test("giải chưa khai báo trong cơ sở dữ liệu thì xếp vào danh sách chờ, không phải lỗi", async () => {
  const known = new Map([["2021:2026", 7], ["2019:2026", 9]]);
  const { ready, waiting } = await declared({ seasonId: async (_source, key) => known.get(key) ?? null }, "football-data-org");
  assert.deepEqual(ready.map((c) => c.code), ["PL", "SA"]);
  assert.deepEqual(waiting.map((c) => c.code), ["PD", "BL1", "FL1", "CL", "ELC", "DED", "PPL", "BSA"]);
  assert.equal(new Set(COMPETITIONS.map((c) => c.key)).size, COMPETITIONS.length);
});

test("mã ba chữ của đội được ghi cùng đội hình; chưa có migration thì thôi, không làm hỏng lượt nạp", async () => {
  const s = setup();
  await s.run();
  assert.deepEqual(s.state.codes, ["1:DOI"]);
  const old = setup((u) => new Response(JSON.stringify(u.includes("/teams") ? { teams: [teams.teams[0], { ...teams.teams[0]!, id: 2, tla: "HAI" }] } : matches)));
  old.state.codesReady = false;
  const out = await old.run();
  assert.deepEqual([old.state.codes, out.failures], [["1:DOI"], []]);
});

test("giải chỉ gom dữ liệu không nằm trong danh sách đi qua mô hình", () => {
  assert.deepEqual(COMPETITIONS.filter((c) => c.ingest_only).map((c) => c.code), ["CL", "DED", "PPL", "BSA"]);
  assert.equal(MODELLED.some((c) => c.ingest_only), false);
  assert.deepEqual(MODELLED.map((c) => c.code), ["PL", "PD", "SA", "BL1", "FL1", "ELC"]);
  // Giải chỉ số liệu không phải cúp liên giải: không được lọt vào việc khoá dự đoán qua nhánh cúp.
  assert.deepEqual(COMPETITIONS.filter((c) => c.shared_with).map((c) => c.code), ["CL"]);
});

test("nguồn trả nhầm trận đã xong về chưa đá thì bỏ qua; trận dời lịch, hoãn hay có kết quả vẫn được ghi", async () => {
  const now = Date.parse("2026-12-26T17:51:00Z"), at = (status: string, kickoff_at: string) => isStale({ status, kickoff_at } as Parameters<typeof isStale>[0], now);
  assert.equal(at("scheduled", "2026-12-26T12:30:00Z"), true);
  assert.equal(at("live", "2026-12-26T12:30:00Z"), true);
  assert.equal(at("live", "2026-12-26T15:00:00Z"), false);
  assert.equal(at("scheduled", "2026-12-26T15:00:00Z"), true);
  assert.equal(at("scheduled", "2026-12-26T17:30:00Z"), false);
  assert.equal(at("scheduled", "2027-01-20T19:00:00Z"), false);
  for (const s of ["finished", "postponed", "cancelled"]) assert.equal(at(s, "2026-12-20T12:30:00Z"), false);
  const s = setup((u) => new Response(JSON.stringify(u.includes("/teams") ? teams : { matches: matches.matches.map((m, i) => (i < 10 ? { ...m, utcDate: "2027-01-09T12:00:00Z" } : m)) })));
  await s.run();
  assert.deepEqual(s.state.batches, [100, 40]);
});
