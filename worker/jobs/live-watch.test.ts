import assert from "node:assert/strict";
import { test } from "node:test";
import { inPlay, missed, snapshot, type InPlay } from "./live-watch.ts";

const NOW = Date.parse("2026-12-26T16:23:00Z");
const m = (id: number, status: string, score: [number, number] | null = null, minutes = 83): InPlay => ({ id, status, kickoff_at: new Date(NOW - minutes * 60_000).toISOString(), home_score: score?.[0] ?? null, away_score: score?.[1] ?? null });

test("chỉ xét trận đã lăn bóng từ 30 phút tới gần bốn giờ và chưa xong", () => {
  assert.deepEqual(inPlay([m(1, "live"), m(2, "scheduled", null, 20), m(3, "finished"), m(4, "scheduled", null, 300), m(5, "postponed"), m(6, "scheduled", null, 30)], NOW).map((x) => x.id), [1, 6]);
});

test("Worker còn sống: không báo, kể cả khi một bàn vừa vào hoặc trận vừa xong", () => {
  assert.equal(missed([], []), null);
  assert.equal(missed([m(1, "live", [0, 0]), m(2, "live", [1, 0])], [m(1, "live", [1, 0]), m(2, "finished", [1, 0])]), null);
  assert.equal(missed([m(1, "live", [0, 0])], [m(1, "live", [1, 0])]), null);
});

test("nguồn chưa báo bóng lăn, hoặc trận bị hoãn, thì không phải lỗi của Worker", () => {
  assert.equal(missed([m(1, "scheduled"), m(2, "scheduled")], [m(1, "scheduled"), m(2, "postponed")]), null);
});

test("Worker dừng: trận vẫn ghi chưa đá, hoặc mọi tỉ số đều cũ", () => {
  assert.match(missed([m(1, "scheduled"), m(2, "live", [0, 0])], [m(1, "live", [0, 0]), m(2, "live", [0, 0])])!, /bỏ lỡ 1\/2 trận trong giờ \(trận 1\)/);
  assert.match(missed([m(1, "live", [0, 0]), m(2, "live", [0, 0])], [m(1, "live", [1, 0]), m(2, "finished", [0, 2])])!, /bỏ lỡ 2\/2/);
});

test("gom trận của các giải đã khai báo", async () => {
  const store = { seasonId: async (_: string, key: string) => (key === "a" ? 1 : null), matches: async (id: number) => [m(id, "live")] };
  assert.deepEqual((await snapshot(store, "x", [{ key: "a" }, { key: "b" }] as never, NOW)).map((x) => x.id), [1]);
});
