import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match } from "./football-view.ts";
import { baseline, daysBetween, lines, movers, percent, playedBetween, questionPath, resultLine, shownPoints, signedPoints, splitOf } from "./question-view.ts";

const run = (id: number, day: number) => ({ id, as_of: new Date(Date.UTC(2026, 11, day, 6)).toISOString(), iterations: 10000 });

test("lần để so: gần nhất đã cách đủ 7 ngày, quá xa thì không so", () => {
  assert.equal(baseline([run(1, 10), run(2, 16), run(3, 18), run(4, 24)], 7)?.id, 2);
  assert.equal(baseline([run(1, 10), run(4, 24)], 7), null, "lần cũ cách 14 ngày: không được gọi là 7 ngày");
  assert.equal(baseline([run(3, 20), run(4, 24)], 7), null);
  assert.equal(baseline([], 7), null);
});

test("xếp theo xác suất, thay đổi dưới 3 điểm không tính là thay đổi", () => {
  const list = lines(new Map([[1, 0.5], [2, 0.3], [3, 0.2], [4, 0.01]]), new Map([[1, 0.42], [2, 0.32], [3, 0.26]]));
  assert.deepEqual(list.map((l) => l.team_id), [1, 2, 3, 4]);
  assert.equal(list[3]!.change, null, "đội chưa có ở lần cũ");
  assert.deepEqual(movers(list).map((m) => [m.team_id, signedPoints(m.change)]), [[1, "+8"], [3, "−6"]]);
  assert.deepEqual(movers(list, 3, 400).map((m) => m.team_id), [], "400 lần mô phỏng: 8 điểm vẫn nằm trong nhiễu");
  assert.deepEqual(movers(list, 3, 800).map((m) => m.team_id), [1], "800 lần: chỉ thay đổi lớn hơn vượt ngưỡng");
  assert.deepEqual(lines(new Map([[1, 1]]), null), [{ team_id: 1, p: 1, change: null }]);
});

test("trận trong khoảng và câu thuật lại từ phía một đội", () => {
  const m = (id: number, day: number, home: number, away: number, hs: number | null, as: number | null): Match =>
    ({ id, round: "1", kickoff_at: run(0, day).as_of, kickoff_confirmed: true, status: hs === null ? "scheduled" : "finished", home_team_id: home, away_team_id: away, home_score: hs, away_score: as, slug_vi: "a", slug_en: "a" });
  const matches = [m(1, 15, 1, 2, 3, 0), m(2, 19, 3, 1, 1, 1), m(3, 22, 1, 4, 0, 2), m(4, 23, 1, 5, null, null), m(5, 20, 2, 3, 1, 0)];
  const got = playedBetween(matches, 1, run(0, 16).as_of, run(0, 24).as_of);
  assert.deepEqual(got.map((x) => x.id), [2, 3]);
  const name = (id: number) => `Đội ${id}`;
  assert.equal(resultLine("vi", 1, got[0]!, name), "hoà Đội 3 1–1");
  assert.equal(resultLine("vi", 1, got[1]!, name), "thua Đội 4 0–2");
  assert.equal(resultLine("en", 1, matches[0]!, name), "beat Đội 2 3–0");
  assert.equal(resultLine("en", 2, matches[0]!, name), "lost to Đội 1 0–3");
});

test("cách viết số và đường dẫn", () => {
  assert.deepEqual([0, 0.004, 0.615, 0.995, 1].map(percent), ["0%", "<1%", "62%", ">99%", "100%"]);
  assert.equal(signedPoints(0.004), "0");
  assert.equal(daysBetween(run(0, 15).as_of, run(0, 24).as_of), 9);
  assert.equal(questionPath("vi"), "/vi/du-bao");
  assert.equal(questionPath("en", { slug: { vi: "a", en: "b" } }), "/en/forecasts/b");
});

test("tách thay đổi: hai phần cộng lại đúng con số đang hiện; khác mốc hoặc lệch xa thì không hiện", () => {
  const since = run(0, 16).as_of;
  const moved = { since, own: -0.104, others: -0.066 };
  assert.deepEqual(splitOf(moved, { p: 0.5, change: -0.17 }, since.replace("Z", "+00:00")), { own: -10, others: -7 });
  assert.deepEqual(splitOf({ since, own: -0.001, others: 0.035 }, { p: 0.5, change: 0.034 }, since), { own: 0, others: 3 });
  assert.equal(splitOf(moved, { p: 0.5, change: -0.17 }, run(0, 15).as_of), null);
  assert.equal(splitOf(moved, { p: 0.5, change: -0.13 }, since), null);
  assert.equal(splitOf(undefined, { p: 0.5, change: -0.17 }, since), null);
  assert.equal(splitOf(moved, { p: 0.5, change: -0.17 }, null), null);
});

test("số điểm thay đổi luôn bằng hiệu hai con số đang hiện, và hai phần tách cộng lại đúng số đó", () => {
  // 27,6% từ 20,4%: hiện 28% và 20%, nên phải ghi 8 dù hiệu thật là 7,2.
  const line = { p: 0.276, change: 0.276 - 0.204 }, since = run(0, 16).as_of;
  assert.equal(shownPoints(line), 8);
  assert.deepEqual(splitOf({ since, own: 0.081, others: -0.009 }, line, since), { own: 8, others: 0 });
  assert.equal(shownPoints({ p: 0.3, change: null }), 0);
});
