import assert from "node:assert/strict";
import { test } from "node:test";
import { goalsByTeam, rankScorers } from "./scorers-view.ts";

const r = (name: string, team_id: number, played: number, goals: number, penalties: number | null) => ({ slug: name, name, team_id, played, goals, penalties, recorded_at: "2026-12-23T00:00:00Z" });

test("xếp hạng: cùng số bàn thì đồng hạng, ít phạt đền hơn đứng trước; bỏ người chưa ghi bàn", () => {
  const out = rankScorers([r("C", 1, 10, 8, 0), r("A", 1, 16, 15, 1), r("B", 2, 12, 8, 3), r("D", 2, 9, 0, 0), r("E", 3, 16, 7, null)], new Map([[1, 30], [2, 16]]));
  assert.deepEqual(out.map((x) => [x.name, x.rank]), [["A", 1], ["C", 2], ["B", 2], ["E", 4]]);
  assert.deepEqual([out[0]!.open_play, out[0]!.team_share, out[0]!.per_match], [14, 0.5, 15 / 16]);
  assert.equal(out[3]!.open_play, null); // nguồn không cho số phạt đền
  assert.equal(out[3]!.team_share, null); // không biết bàn của đội
  assert.equal(rankScorers([r("A", 1, 16, 15, 1), r("C", 1, 10, 8, 0)], new Map(), 1).length, 1);
});

test("vừa chuyển đội: bàn nhiều hơn bàn của đội mới thì không tính tỉ trọng", () => {
  assert.equal(rankScorers([r("A", 2, 16, 9, 0)], new Map([[2, 5]]))[0]!.team_share, null);
});

test("bàn của đội chỉ tính trận đã xong", () => {
  const m = (h: number, a: number, hs: number | null, as: number | null, status = "finished") => ({ status, home_team_id: h, away_team_id: a, home_score: hs, away_score: as });
  assert.deepEqual([...goalsByTeam([m(1, 2, 3, 1), m(2, 1, 2, 2), m(1, 2, 1, 0, "live"), m(1, 2, null, null, "scheduled")])], [[1, 5], [2, 3]]);
});
