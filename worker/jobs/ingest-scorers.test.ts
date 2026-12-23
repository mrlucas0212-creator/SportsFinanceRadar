import assert from "node:assert/strict";
import { test } from "node:test";
import { mapScorer } from "../ingest/football-data-org/map.ts";
import type { NormalizedScorer } from "../ingest/types.ts";
import { ingestScorers, type ScorerStore } from "./ingest-scorers.ts";

const NOW = Date.UTC(2026, 11, 23, 12);
const COMPS = [{ code: "PL", season: "2026", key: "2021:2026" }, { code: "PD", season: "2026", key: "2014:2026" }];
const row: NormalizedScorer = { player_key: "1", team_key: "9", played: 16, goals: 15, assists: null, penalties: 1 };

function setup(options: { last?: Record<string, number>; migrated?: boolean; fail?: string } = {}) {
  const state = { asked: [] as string[], saved: [] as string[], raw: 0, jobs: [] as string[] };
  const store: ScorerStore = {
    startJob: async () => state.jobs.push("") - 1,
    finishJob: async (id, r) => void (state.jobs[id] = r.error ?? `ok:${r.records}`),
    saveRaw: async () => void state.raw++,
    lastSuccess: async (job) => options.last?.[job] ?? null,
    ingestScorers: async (_s, key, rows) => (options.migrated === false ? null : (state.saved.push(`${key}:${rows.length}`), { added: key.startsWith("2021") ? 1 : 0, unchanged: 0, skipped: 2 })),
  };
  const provider = {
    name: "football-data-org",
    scorers: async (code: string, season: string) => {
      state.asked.push(code);
      if (options.fail === code) throw new Error("football-data.org trả 500");
      return { endpoint: `competitions/${code}/scorers`, params: { season, limit: "100" }, raw: {}, data: [row] };
    },
  };
  return { state, run: () => ingestScorers({ store, provider, competitions: COMPS, now: () => NOW, log: () => {} }) };
}

test("mỗi giải một lần gọi; chỉ giữ bản thô khi có số mới", async () => {
  const s = setup();
  assert.deepEqual(await s.run(), { warnings: [] });
  assert.deepEqual(s.state.asked, ["PL", "PD"]);
  assert.deepEqual(s.state.saved, ["2021:2026:1", "2014:2026:1"]);
  assert.deepEqual(s.state.jobs, ["ok:1", "ok:0"]);
  assert.equal(s.state.raw, 1);
});

test("giải vừa nạp trong ngày thì không gọi lại; lỗi của một giải chỉ là cảnh báo và không chặn giải sau", async () => {
  const recent = setup({ last: { "ingest-scorers:PL": NOW - 3 * 3_600_000 } });
  await recent.run();
  assert.deepEqual(recent.state.asked, ["PD"]);
  const broken = setup({ fail: "PL" });
  assert.deepEqual((await broken.run()).warnings, ["ingest-scorers:PL: football-data.org trả 500"]);
  assert.deepEqual(broken.state.asked, ["PL", "PD"]);
});

test("chưa có migration: dừng sau giải đầu, không gọi nguồn thêm", async () => {
  const s = setup({ migrated: false });
  assert.deepEqual(await s.run(), { warnings: [] });
  assert.deepEqual(s.state.asked, ["PL"]);
  assert.deepEqual(s.state.jobs, ["chưa có migration 0023"]);
});

test("đọc một dòng ghi bàn của nguồn: thiếu số trận hoặc số bàn thì bỏ", () => {
  const base = { player: { id: 38101 }, team: { id: 65 }, playedMatches: 16, goals: 15, assists: null, penalties: 1 };
  assert.deepEqual(mapScorer(base), { player_key: "38101", team_key: "65", played: 16, goals: 15, assists: null, penalties: 1 });
  assert.equal(mapScorer({ ...base, playedMatches: null }), null);
  assert.equal(mapScorer({ ...base, goals: -1 }), null);
});
