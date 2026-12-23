import assert from "node:assert/strict";
import { test } from "node:test";
import { indexRows, leagueStrengths, scaleOf, type SharedIndex } from "./index-view.ts";

// Đội và điểm đều là giả.
const index: SharedIndex = {
  as_of: "2026-12-24",
  rows: [{ team_id: 2, rating: 1700, sd: 40, rank: 2 }, { team_id: 1, rating: 1800, sd: 50, rank: 1 }, { team_id: 3, rating: 1500, sd: 70, rank: 4 }, { team_id: 4, rating: 1600, sd: 45, rank: 3 }],
  before: { as_of: "2026-11-26", ratings: new Map([[1, 1790], [2, 1712.4]]) },
};
const leagueOf = (id: number) => (id <= 2 ? "a" : id === 4 ? "b" : null);

test("bảng Index: theo hạng, có khoảng 90%, nhãn ước lượng và mức đổi", () => {
  const rows = indexRows(index, leagueOf);
  assert.deepEqual(rows.map((r) => r.team_id), [1, 2, 4, 3]);
  assert.deepEqual([rows[0]!.low, rows[0]!.high, rows[0]!.estimate, rows[0]!.change, rows[0]!.league], [1718, 1882, false, 10, "a"]);
  assert.equal(rows[1]!.change, -12);
  // Đội chưa có ở lần chụp cũ thì không có mức đổi; độ bất định lớn thì là ước lượng.
  assert.deepEqual([rows[3]!.change, rows[3]!.estimate, rows[3]!.league], [null, true, null]);
  assert.equal(indexRows({ ...index, before: null }, leagueOf)[0]!.change, null);
});

test("sức mạnh giải: trung bình các đội, nhóm chỉ dự cúp đứng cuối", () => {
  const got = leagueStrengths(indexRows({ ...index, rows: [...index.rows, { team_id: 5, rating: 1900, sd: 70, rank: 1 }] }, leagueOf));
  assert.deepEqual(got.map((g) => [g.league, g.teams, g.mean, g.best.team_id, g.top_half]), [["a", 2, 1750, 1, 1800], ["b", 1, 1600, 4, 1600], [null, 2, 1700, 5, 1900]]);
});

test("thang chung: đầu thấp nhất là 0, đầu cao nhất là 100", () => {
  const rows = indexRows(index, leagueOf);
  const at = scaleOf(rows);
  assert.deepEqual([at(Math.min(...rows.map((r) => r.low))), at(Math.max(...rows.map((r) => r.high)))], [0, 100]);
  assert.ok(at(1800) > at(1700));
});
