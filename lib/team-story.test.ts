import assert from "node:assert/strict";
import { test } from "node:test";
import { schedules, teamStory, type TeamFacts } from "./team-story.ts";

// Đội và con số là giả.
const m = (home: number, away: number, day: number, status = "scheduled") => ({ home_team_id: home, away_team_id: away, kickoff_at: `2027-01-${String(day).padStart(2, "0")}T15:00:00Z`, status });
const ratings = new Map([[1, 1700], [2, 1600], [3, 1500], [4, 1400]]);

test("độ khó lịch: trung bình Index đối thủ của các trận sắp tới, xếp từ khó tới dễ", () => {
  const s = schedules([m(1, 2, 3), m(3, 4, 3), m(1, 3, 10), m(2, 4, 10), m(4, 1, 17), m(2, 3, 17), m(1, 4, 1, "finished")], ratings, 2);
  const of = (id: number) => s.find((x) => x.team_id === id)!;
  assert.deepEqual(of(1).fixtures.map((f) => [f.opponent_id, f.at_home]), [[2, true], [3, true]]);
  assert.deepEqual([of(1).mean, of(4).mean, of(2).mean, of(3).mean], [1550, 1550, 1550, 1550]);
  const t = schedules([m(1, 2, 3), m(3, 4, 3), m(4, 1, 10), m(2, 3, 10)], ratings, 5);
  assert.deepEqual(t.map((x) => [x.team_id, x.mean, x.rank]), [[2, 1600, 1], [4, 1600, 2], [1, 1500, 3], [3, 1500, 4]]);
  assert.deepEqual(schedules([m(1, 9, 3)], ratings), [{ team_id: 9, fixtures: [{ opponent_id: 1, at_home: false, rating: 1700 }], mean: 1700, rank: 1, of: 1 }]);
});

const facts: TeamFacts = {
  name: "Đội A", teams: 20, standing: { rank: 3, points: 30, played: 16 },
  index: { team_id: 1, rating: 1612.4, rank: 4, change: 12.2, since: "2026-12-15T00:00:00Z" },
  odds: { title: 0.021, top4: 0.61, relegation: 0 },
  ranks: { team_id: 1, ranks: [], expected: 3.4, likely: 3, low: 2, high: 6 },
  schedule: { team_id: 1, fixtures: [1, 2, 3, 4, 5].map((k) => ({ opponent_id: k, at_home: true, rating: 1500 })), mean: 1583.2, rank: 2, of: 20 },
};

test("hồ sơ đội: đủ dữ kiện thì đủ năm câu, hai ngôn ngữ", () => {
  assert.deepEqual(teamStory("vi", facts), [
    "Đội A đang đứng thứ 3 trong 20 đội với 30 điểm sau 16 trận.",
    "Lucas Index của đội là 1.612, xếp thứ 4 trong 20 đội; tăng 12 điểm kể từ 15/12.",
    "Mô phỏng phần còn lại của mùa cho đội 61% khả năng vào top 4.",
    "Thứ hạng cuối mùa dễ xảy ra nhất là 3; 8 trên 10 lần mô phỏng nằm trong khoảng 2–6.",
    "5 trận sắp tới gặp các đối thủ có Lucas Index trung bình 1.583: lịch thuộc nhóm khó nhất giải (khó thứ 2 trong 20 đội).",
  ]);
  assert.deepEqual(teamStory("en", facts), [
    "Đội A are 3rd of 20 with 30 points from 16 matches.",
    "Their Lucas Index is 1,612, ranked 4th of 20; up 12 points since 15 December.",
    "Simulating the rest of the season gives them a 61% chance of a top-four finish.",
    "Their likeliest finish is 3rd; 8 simulations in 10 put them between 2nd and 6th.",
    "Their next 5 opponents average a Lucas Index of 1,583: among the hardest runs in the league (2nd hardest of 20).",
  ]);
});

test("hồ sơ đội: thiếu dữ kiện thì bỏ câu; đội giữa bảng có câu riêng", () => {
  assert.equal(teamStory("vi", { ...facts, index: null, odds: null, ranks: null, schedule: null }).length, 1);
  const mid = teamStory("vi", { ...facts, odds: { title: 0, top4: 0.01, relegation: 0.02 }, ranks: { ...facts.ranks!, low: 9, high: 9 }, schedule: { ...facts.schedule!, rank: 19, fixtures: facts.schedule!.fixtures.slice(0, 2) } });
  assert.match(mid[2]!, /giữa bảng/);
  assert.equal(mid[3], "Thứ hạng cuối mùa gần như chắc chắn là 9.");
  assert.equal(mid.length, 4, "còn dưới ba trận thì không nói về lịch");
  assert.match(teamStory("en", { ...facts, schedule: { ...facts.schedule!, rank: 20 } })[4]!, /among the easiest runs/);
});
