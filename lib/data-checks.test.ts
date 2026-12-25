import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSeason, summarise, type CheckMatch } from "./data-checks.ts";

const NOW = new Date("2026-12-25T12:00:00Z");
const DAY = 86_400_000;
let id = 0;
const game = (home: number, away: number, day: number, over: Partial<CheckMatch> = {}): CheckMatch => ({
  id: ++id, round: null, kickoff_at: new Date(NOW.getTime() + day * DAY).toISOString(), kickoff_confirmed: true,
  status: day < 0 ? "finished" : "scheduled", home_team_id: home, away_team_id: away, home_score: day < 0 ? 1 : null, away_score: day < 0 ? 0 : null, ...over,
});
/** Mùa bốn đội, đủ 12 cặp, mỗi tuần một trận cho mỗi đội. */
const season = (): CheckMatch[] => {
  id = 0;
  const legs: [number, number][][] = [[[1, 2], [3, 4]], [[1, 3], [2, 4]], [[1, 4], [2, 3]]];
  return [...legs, ...legs.map((r) => r.map(([a, b]) => [b, a] as [number, number]))].flatMap((round, k) => round.map(([h, a]) => game(h, a, (k - 3) * 7 - 1, { round: String(k + 1) })));
};
const keys = (m: CheckMatch[], ...rest: Parameters<typeof checkSeason> extends [unknown, unknown, ...infer R] ? R : never) => checkSeason(m, NOW, ...rest).map((f) => f.check);

test("mùa sạch thì không báo gì", () => assert.deepEqual(keys(season()), []));

test("cặp đấu trùng là lỗi; thiếu cặp là cảnh báo; cúp thì bỏ qua cả hai", () => {
  const dup = [...season(), game(1, 2, 60)];
  const found = checkSeason(dup, NOW);
  assert.deepEqual(found.map((f) => [f.check, f.severity, f.match_ids]), [["duplicate_fixture", "error", [1, 13]]]);
  assert.deepEqual(keys(season().slice(1)), ["missing_fixture"]);
  assert.deepEqual(keys(dup.slice(1), [], { league: false }), []);
  assert.deepEqual(keys([...season(), game(1, 2, 60, { status: "cancelled" })]), [], "trận đã huỷ không tính");
});

test("một đội hai trận trong một lượt, hoặc hai trận cách nhau dưới 40 giờ", () => {
  const m = season();
  m[2]!.round = "1"; // trận 1-3 bị ghi nhầm vào lượt 1, nơi đội 1 và 3 đã có trận
  assert.deepEqual(checkSeason(m, NOW).map((f) => [f.check, f.match_ids]), [["team_twice_in_round", [1, 2, 3]]]);
  const near = season();
  near[2]!.kickoff_at = new Date(new Date(near[0]!.kickoff_at).getTime() + DAY).toISOString();
  assert.deepEqual(checkSeason(near, NOW).map((f) => [f.check, f.match_ids]), [["too_close", [1, 3]], ["too_close", [2, 3]]]);
  near[2]!.kickoff_confirmed = false;
  assert.deepEqual(keys(near), [], "giờ chưa chốt thì chưa xét");
});

test("kết quả ở tương lai, trận kẹt ở trạng thái đang đá, tỉ số hiếm", () => {
  const m = season();
  m[11] = { ...m[11]!, status: "finished", home_score: 2, away_score: 2 };
  m[10] = { ...m[10]!, kickoff_at: new Date(NOW.getTime() - 5 * 3_600_000).toISOString(), status: "live" };
  m[0] = { ...m[0]!, home_score: 11, away_score: 0 };
  assert.deepEqual(keys(m).filter((k) => k !== "too_close").sort(), ["finished_in_future", "score_outlier", "stuck_live"]);
});

test("tỉ số đổi sau khi đã chấm điểm là lỗi, mỗi trận báo một lần", () => {
  const m = season();
  const found = checkSeason(m, NOW, [{ match_id: 1, home_score: 1, away_score: 0 }, { match_id: 2, home_score: 0, away_score: 0 }, { match_id: 2, home_score: 0, away_score: 0 }]);
  assert.deepEqual(found.map((f) => [f.check, f.severity, f.match_ids]), [["score_changed", "error", [2]]]);
  assert.match(found[0]!.detail, /0-0.*1-0/);
  assert.deepEqual(summarise([...found, ...found]).map((s) => [s.check, s.count, s.match_ids]), [["score_changed", 2, [2]]]);
});
