import assert from "node:assert/strict";
import { test } from "node:test";
import { goalsByTeam, rankScorers, seasonGoals } from "./scorers-view.ts";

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

test("mùa trước gộp theo cầu thủ; đường bàn thắng giữ lần chụp cuối mỗi ngày và bỏ ngày không đổi", async () => {
  const { pastBySlug, goalTimeline } = await import("./scorers-view.ts");
  assert.deepEqual([...pastBySlug([{ slug: "a", played: 20, goals: 9 }, { slug: "b", played: 30, goals: 4 }, { slug: "a", played: 14, goals: 6 }])], [["a", { played: 34, goals: 15 }], ["b", { played: 30, goals: 4 }]]);
  const shot = (recorded_at: string, played: number, goals: number) => ({ recorded_at, played, goals });
  const t = goalTimeline([shot("2026-12-27T09:00:00Z", 17, 16), shot("2026-12-23T09:00:00Z", 16, 15), shot("2026-12-27T21:00:00Z", 17, 17), shot("2026-12-28T09:00:00Z", 17, 17), shot("2026-12-30T09:00:00Z", 18, 17)]);
  assert.deepEqual(t, { points: [{ date: "2026-12-23", played: 16, goals: 15 }, { date: "2026-12-27", played: 17, goals: 17 }, { date: "2026-12-30", played: 18, goals: 17 }], ready: false });
  assert.equal(goalTimeline([...Array(4)].map((_, i) => shot(`2027-01-0${i + 1}T09:00:00Z`, 20 + i, 18 + i))).ready, true);
});

test("bàn thắng qua từng mùa của một cầu thủ: mùa mới trước, không đếm hai lần mùa đang đá", () => {
  const row = { league: "premier-league", team: null, penalties: null, recorded_at: null };
  const lines = seasonGoals([
    { ...row, start: 2024, played: 0, goals: 0 }, { ...row, start: 2026, played: 9, goals: 3 },
    { ...row, start: 2026, played: 10, goals: 5, recorded_at: "2026-12-30T00:00:00Z" }, { ...row, start: 2025, played: 30, goals: 12 }, { ...row, start: 2025, league: "serie-a", played: 8, goals: 14 },
  ]);
  assert.deepEqual(lines.map((l) => [l.label, l.league, l.goals, l.per_match]), [["2026/27", "premier-league", 5, 0.5], ["2025/26", "serie-a", 14, 1.75], ["2025/26", "premier-league", 12, 0.4], ["2024/25", "premier-league", 0, null]]);
  assert.equal(seasonGoals([{ ...row, start: 1999, played: 1, goals: 1 }])[0]!.label, "1999/00");
});
