import assert from "node:assert/strict";
import { test } from "node:test";
import type { NormalizedMatch } from "../ingest/types.ts";
import { ingestPast, pastRows, type PastStore } from "./ingest-past.ts";

// Trận và mã là giả.
const NOW = Date.UTC(2026, 11, 23, 12);
const DAY = 24 * 3_600_000;
const COMPS = [{ code: "PL", key: "2021:2026", history: ["2024", "2025"] }, { code: "PD", key: "2014:2026", history: ["2025"] }];
const match = (over: Partial<NormalizedMatch>): NormalizedMatch => ({
  provider_key: "m1", competition: { key: "c", name: "C" }, season_key: "s", round: null, home: { key: "1", name: "A" }, away: { key: "2", name: "B" }, venue: null,
  kickoff_at: "2025-09-01T19:00:00Z", kickoff_confirmed: true, status: "finished", minute: null, score: { home: 3, away: 1 }, score_90: { home: 2, away: 1 }, ...over,
} as NormalizedMatch);

function setup(options: { last?: Record<string, number>; migrated?: boolean; fail?: string } = {}) {
  const state = { asked: [] as string[], saved: [] as string[], jobs: [] as string[] };
  const store: PastStore = {
    startJob: async () => state.jobs.push("") - 1,
    finishJob: async (id, r) => void (state.jobs[id] = r.error ?? `ok:${r.records}`),
    lastSuccess: async (job) => options.last?.[job] ?? null,
    ingestPastResults: async (_s, key, rows) => (options.migrated === false ? null : (rows.length > 0 && state.saved.push(`${key}:${rows.length}`), { added: rows.length, unchanged: 0, skipped: 1 })),
  };
  const provider = {
    name: "football-data-org",
    matchesBySeason: async (code: string, season: string) => {
      state.asked.push(`${code}:${season}`);
      if (options.fail === code) throw new Error("football-data.org trả 500");
      return { endpoint: "", params: {}, raw: {}, data: [match({}), match({ provider_key: "m2", status: "scheduled", score_90: null })] };
    },
  };
  return { state, run: () => ingestPast({ store, provider, competitions: COMPS, now: () => NOW, log: () => {} }) };
}

test("dòng lịch sử: chỉ trận đã xong, tỉ số 90 phút, ngày theo UTC", () => {
  assert.deepEqual(pastRows("2025", [match({}), match({ provider_key: "m2", status: "postponed" }), match({ provider_key: "m3", score_90: null })]),
    [{ key: "m1", year: 2025, played_on: "2025-09-01", home_key: "1", away_key: "2", home_score: 2, away_score: 1 }]);
});

test("mỗi giải hỏi từng mùa trong danh sách; vừa nạp trong 30 ngày thì thôi", async () => {
  const all = setup();
  assert.deepEqual((await all.run()).warnings, []);
  assert.deepEqual([all.state.asked, all.state.saved, all.state.jobs], [["PL:2024", "PL:2025", "PD:2025"], ["2021:2026:1", "2021:2026:1", "2014:2026:1"], ["ok:2", "ok:1"]]);
  const recent = setup({ last: { "ingest-past:PL": NOW - 29 * DAY, "ingest-past:PD": NOW - 31 * DAY } });
  await recent.run();
  assert.deepEqual(recent.state.asked, ["PD:2025"]);
});

test("chưa có migration thì không gọi nguồn; nguồn lỗi chỉ là cảnh báo và giải sau vẫn chạy", async () => {
  const old = setup({ migrated: false });
  assert.deepEqual([(await old.run()).warnings, old.state.asked, old.state.jobs], [[], [], []]);
  const bad = setup({ fail: "PL" });
  const out = await bad.run();
  assert.deepEqual([out.warnings, bad.state.jobs], [["ingest-past:PL: football-data.org trả 500"], ["football-data.org trả 500", "ok:1"]]);
});
