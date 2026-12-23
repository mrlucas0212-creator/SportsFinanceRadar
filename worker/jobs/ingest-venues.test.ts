import assert from "node:assert/strict";
import { test } from "node:test";
import { TEAM_QIDS } from "../ingest/wikidata/teams.ts";
import type { TeamVenue } from "../ingest/wikidata/venues.ts";
import { ingestFounded, ingestVenues, type VenueStore } from "./ingest-venues.ts";

// Sân và con số là giả, chỉ để kiểm luồng chạy.
const NOW = Date.UTC(2027, 0, 10);
const u = (id: string) => ({ value: `http://www.wikidata.org/entity/${id}` });
const body = { results: { bindings: [
  { club: u(TEAM_QIDS.arsenal!), venue: u("Q10"), venueLabel: { value: "Sân A" }, rank: { value: "x#NormalRank" }, cc: { value: "GB" }, cap: { value: "60000" }, capRank: { value: "x#NormalRank" } },
  { club: u(TEAM_QIDS.chelsea!), venue: u("Q11"), venueLabel: { value: "Sân B" }, rank: { value: "x#NormalRank" } },
] } };

function setup(options: { last?: number | null; migrated?: boolean; status?: number } = {}) {
  const state = { calls: 0, saved: [] as TeamVenue[], raw: 0, jobs: [] as (string | null)[] };
  const store: VenueStore = {
    startJob: async () => state.jobs.push(null) - 1,
    finishJob: async (id, r) => void (state.jobs[id] = r.error ?? `ok:${r.records}`),
    saveRaw: async () => void state.raw++,
    lastSuccess: async () => options.last ?? null,
    ingestTeamFounded: async () => "unchanged",
    ingestTeamVenue: async (v) => (options.migrated === false ? null : (state.saved.push(v), v.team_slug === "arsenal" ? "saved" : "unchanged")),
  };
  const fetcher = (async () => (state.calls++, new Response(JSON.stringify(body), { status: options.status ?? 200 }))) as unknown as typeof fetch;
  return { state, run: (force = false) => ingestVenues({ store, fetch: fetcher, now: () => NOW, log: () => {}, force }) };
}

test("ghi sân của các đội Wikidata trả về; giữ bản thô khi có gì đổi", async () => {
  const s = setup();
  assert.deepEqual(await s.run(), { warnings: [] });
  assert.deepEqual(s.state.saved.map((v) => [v.team_slug, v.name, v.capacity]), [["arsenal", "Sân A", 60000], ["chelsea", "Sân B", null]]);
  assert.deepEqual([s.state.calls, s.state.raw, s.state.jobs], [1, 1, ["ok:1"]]);
});

test("mới chạy trong tuần thì không gọi Wikidata; ép chạy thì gọi", async () => {
  const s = setup({ last: NOW - 3 * 24 * 3_600_000 });
  await s.run();
  assert.deepEqual([s.state.calls, s.state.jobs.length], [0, 0]);
  await s.run(true);
  assert.equal(s.state.calls, 1);
});

test("chưa có migration: không báo đỏ, lượt sau thử lại", async () => {
  const s = setup({ migrated: false });
  assert.deepEqual(await s.run(), { warnings: [] });
  assert.deepEqual([s.state.raw, s.state.jobs], [0, ["chưa có migration 0019"]]);
});

test("Wikidata lỗi: chỉ cảnh báo", async () => {
  const s = setup({ status: 503 });
  const { warnings } = await s.run();
  assert.match(warnings[0] ?? "", /ingest-venues: Wikidata trả 503/);
  assert.equal(s.state.saved.length, 0);
});

test("năm thành lập: ghi năm sớm nhất của từng đội; chưa có migration thì bỏ qua và thử lại lượt sau; mỗi tháng một lần", async () => {
  const date = (club: string, year: number) => ({ club: u(club), date: { value: `${year}-01-01T00:00:00Z` }, prec: { value: "9" } });
  const founded = { results: { bindings: [date(TEAM_QIDS.arsenal!, 1886), date(TEAM_QIDS.chelsea!, 2005), date(TEAM_QIDS.chelsea!, 1905)] } };
  const make = (options: { last?: number | null; migrated?: boolean } = {}) => {
    const state = { calls: 0, got: [] as string[], raw: 0, jobs: [] as (string | null)[] };
    const store: VenueStore = {
      startJob: async () => state.jobs.push(null) - 1,
      finishJob: async (id, r) => void (state.jobs[id] = r.error ?? `ok:${r.records}`),
      saveRaw: async () => void state.raw++,
      lastSuccess: async () => options.last ?? null,
      ingestTeamVenue: async () => "unchanged",
      ingestTeamFounded: async (f) => (options.migrated === false ? null : (state.got.push(`${f.team_slug}:${f.year}`), "saved")),
    };
    const fetcher = (async () => (state.calls++, new Response(JSON.stringify(founded)))) as unknown as typeof fetch;
    return { state, run: () => ingestFounded({ store, fetch: fetcher, now: () => NOW, log: () => {} }) };
  };
  const ok = make();
  assert.deepEqual(await ok.run(), { warnings: [] });
  assert.deepEqual(ok.state.got, ["arsenal:1886", "chelsea:1905"]);
  assert.deepEqual(ok.state.jobs, ["ok:2"]);
  assert.equal(ok.state.raw, 1);
  const early = make({ migrated: false });
  await early.run();
  assert.deepEqual(early.state.jobs, ["chưa có migration 0022"]);
  const recent = make({ last: NOW - 3 * 24 * 3_600_000 });
  await recent.run();
  assert.equal(recent.state.calls, 0);
});
