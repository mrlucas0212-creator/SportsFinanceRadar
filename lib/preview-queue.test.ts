import assert from "node:assert/strict";
import { test } from "node:test";
import { leagueTrust } from "./league-backtest.ts";
import { rankPreviews, watchReason } from "./preview-queue.ts";

const q = (id: string, over: object) => ({ id, league: "premier-league", kickoff_at: "2027-01-03T15:00:00Z", radar_ai: true, important: false, watch: null as string | null, ...over });

test("trận đáng xem và trận đội lớn đứng trước; trận chưa khoá dự đoán không bao giờ được chọn", () => {
  const out = rankPreviews([q("thường", { kickoff_at: "2027-01-02T12:00:00Z" }), q("chưa khoá", { radar_ai: false, important: true, watch: "top" }), q("lớn", { important: true }), q("cả hai", { important: true, watch: "even", kickoff_at: "2027-01-04T15:00:00Z" }), q("hạng nhất", { league: "championship", watch: "top" })], 3);
  assert.deepEqual(out.map((x) => x.id), ["cả hai", "lớn", "hạng nhất", "thường", "chưa khoá"]);
  assert.deepEqual(out.map((x) => x.pick), [true, true, true, false, false]);
  assert.equal(rankPreviews([q("a", { radar_ai: false })])[0]!.pick, false);
});

test("lý do đáng xem theo đúng luật của trang chủ", () => {
  // 12 đội, đội mã nhỏ luôn thắng đội mã lớn: bảng xếp hạng đúng theo mã.
  const season = Array.from({ length: 12 }, (_, i) => i + 1).flatMap((a) => Array.from({ length: 12 - a }, (_, k) => a + k + 1).map((b) => ({ id: a * 100 + b, round: "1", kickoff_at: "2026-10-01T15:00:00Z", status: "finished", home_team_id: a, away_team_id: b, home_score: 1, away_score: 0 })));
  const at = (home_team_id: number, away_team_id: number, p: [number, number, number] | null = null) => watchReason({ home_team_id, away_team_id }, season, p);
  assert.deepEqual([at(1, 5), at(1, 6), at(8, 12), at(7, 12), at(1, 12, [0.36, 0.28, 0.36]), at(1, 12, [0.5, 0.3, 0.2])], ["top", null, "bottom", null, "even", null]);
  assert.equal(watchReason({ home_team_id: 1, away_team_id: 2 }, season.slice(0, 3), null), null, "mới đá vài vòng thì thứ hạng chưa có nghĩa");
});

test("Championship có câu riêng về độ chính xác; giải khác dùng câu chung", () => {
  assert.match(leagueTrust("championship", "Championship", "vi")!, /557 trận mùa 2025\/26.*43,8%.*41,5%/);
  assert.match(leagueTrust("championship", "Championship", "en")!, /43\.8%.*41\.5%/);
  assert.equal(leagueTrust("premier-league", "Premier League", "en"), null);
});
