import assert from "node:assert/strict";
import { test } from "node:test";
import { checkData, type CheckStore } from "./check-data.ts";
import type { Competition } from "./ingest-football.ts";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const league: Competition = { code: "PL", season: "2026", key: "2021:2026", history: [], zone: "Europe/London" };
const cup: Competition = { ...league, code: "CL", key: "2001:2026", shared_with: ["PL"] };
const game = (id: number, home: number, away: number) => ({ id, round: null, kickoff_at: new Date(NOW - id * 7 * 86_400_000).toISOString(), status: "finished", home_team_id: home, away_team_id: away, home_score: 1, away_score: 0 });

test("báo điều sai của từng giải thành cảnh báo, ghi sổ, và không dừng khi một giải lỗi", async () => {
  const book: [number, number][] = [];
  const store: CheckStore = {
    seasonId: async (_s, key) => (key === league.key ? 1 : key === cup.key ? 6 : null),
    matches: async (id) => { if (id === 6) throw new Error("mất mạng"); return [game(1, 1, 2), game(2, 1, 2)]; },
    scoredAt: async () => [{ match_id: 1, home_score: 0, away_score: 0 }],
    recordIssues: async (id, f) => (book.push([id, f.length]), { opened: f.length, closed: 0 }),
  };
  const lines: string[] = [];
  const { warnings } = await checkData({ store, source: "x", competitions: [league, cup, { ...league, code: "ZZ", key: "chua-khai" }], now: () => NOW, log: (l) => lines.push(l) });
  assert.deepEqual(warnings.map((w) => w.split(":")[0] + ":" + (/\((\w+),/.exec(w)?.[1] ?? "")), ["Dữ liệu PL:duplicate_fixture", "Dữ liệu PL:score_changed", "check-data CL:"]);
  assert.match(warnings[0]!, /SAI.*trận 1, 2/);
  assert.deepEqual(book, [[1, 2]]);
  assert.match(lines.at(-1)!, /2 trận/);
});

test("kho cũ không có sổ và không có tỉ số lúc chấm vẫn chạy", async () => {
  const { warnings } = await checkData({ store: { seasonId: async () => 1, matches: async () => [game(1, 1, 2), game(2, 2, 1)] }, source: "x", competitions: [league], now: () => NOW, log: () => {} });
  assert.deepEqual(warnings, []);
});
