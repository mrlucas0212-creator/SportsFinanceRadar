import assert from "node:assert/strict";
import { test } from "node:test";
import { extrasAt, type ExtrasInput } from "./fact-extras.ts";
import type { Match } from "./football-view.ts";

// Số giả lập.
const game = (id: number, home: number, away: number, kickoff_at: string, status = "scheduled") => ({ id, home_team_id: home, away_team_id: away, kickoff_at, status, round: "1", home_score: status === "finished" ? 1 : null, away_score: status === "finished" ? 0 : null }) as unknown as Match;
const mine = game(1, 10, 20, "2026-12-26T15:00:00Z");
const run = (as_of: string, p: number) => ({ as_of, rows: [{ match_id: 1, team_id: 20, kind: "top4", p_if_home: 0.08, p_if_draw: 0.15, p_if_away: p, n_home: 5000, n_draw: 2500, n_away: 2500 }] });
const none: ExtrasInput = { runs: [], favourites: [], peers: [] };
const shares = { p_home: 0.5, p_draw: 0.25, p_away: 0.25 };

test("lần mô phỏng: lấy đúng lần trước mốc, bỏ lần quá cũ và lần trước khi đội đá thêm trận", () => {
  const runs = [run("2026-12-25T10:00:00Z", 0.24), run("2026-12-24T12:00:00Z", 0.23), run("2026-12-23T11:00:00Z", 0.2)], wins = (matches: Match[], at: string) => extrasAt({ ...none, runs }, mine, matches, null, at).stakes!.map((s) => s.cells[0]!.win);
  assert.deepEqual(wins([mine], "2026-12-26T15:00:00Z"), ["24%", "23%"]);
  assert.deepEqual(wins([mine], "2026-12-24T13:00:00Z"), ["23%"], "bài viết hôm 24 so với số hôm 24");
  assert.deepEqual(wins([mine, game(2, 20, 30, "2026-12-24T20:00:00Z", "finished")], "2026-12-26T15:00:00Z"), ["24%"]);
  assert.deepEqual(extrasAt({ ...none, runs }, mine, [mine], null, "2026-12-26T15:00:00Z").stakes![0], { iterations: 10_000, cells: [{ side: 1, kind: "top4", win: "24%", draw: "15%", lose: "8%" }] });
});

test("độ chuẩn dựng lại từ các trận đã xong trước mốc; dự đoán khoá sau mốc chưa được tính", () => {
  const favourites = Array.from({ length: 60 }, (_, i) => ({ top: 0.5, hit: (i % 2) as 0 | 1, at: new Date(Date.parse("2026-12-01T12:00:00Z") + i * 12 * 3_600_000).toISOString() }));
  const track = extrasAt({ ...none, favourites }, mine, [mine], shares, "2026-12-26T15:00:00Z").track!;
  assert.deepEqual(track[0], { hit: 49, count: 51 });
  assert.ok(track.every((t) => t.count >= 46 && t.count <= 51), "chỉ các bước ngay trước mốc");
  const peers = [{ match: mine, locked_at: "2026-12-24T10:00:00Z", shares, gap: 12 }, { match: { id: 2, kickoff_at: mine.kickoff_at }, locked_at: "2026-12-25T10:00:00Z", shares, gap: 90 }];
  assert.deepEqual(extrasAt({ ...none, peers }, mine, [mine], shares, "2026-12-24T12:00:00Z").peers, [{ mine: true, kickoff_at: mine.kickoff_at, top: ["50"], gap: 12 }]);
});
