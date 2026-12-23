import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match, Team } from "./football-view.ts";
import { leagueFacts, leagueStory, type LeagueFacts } from "./league-summary.ts";

// Đội và tỉ số là giả.
const facts = (over: Partial<LeagueFacts> = {}): LeagueFacts => ({
  leader: { name: "A", points: 37, played: 16 }, second: { name: "B", points: 34 }, favourite: { name: "A", p: 0.624, is_leader: true },
  drop: { rank: 18, team: { name: "X", points: 11 }, safe: { name: "Y", points: 14 } }, hot: { name: "C", points: 13 }, cold: { name: "X", points: 1 },
  climber: { name: "C", from: 9, to: 4 }, faller: { name: "D", from: 6, to: 12 }, attack: "A", defence: "B", scorer: { name: "Người Một", team: "A", goals: 15 }, ...over,
});

test("đủ dữ kiện: dài nhất sáu câu, hai câu đội lên và tụt nhường chỗ trước", () => {
  assert.deepEqual(leagueStory("vi", facts()), [
    "A dẫn đầu với 37 điểm sau 16 trận, hơn B 3 điểm.",
    "Mô phỏng cả mùa cho đội này 62% khả năng vô địch.",
    "Ở cuối bảng, X đứng thứ 18 với 11 điểm, kém vị trí an toàn của Y 3 điểm.",
    "Trong 5 trận gần nhất, C lấy nhiều điểm nhất (13), X ít nhất (1).",
    "Tính theo bàn thắng đã chỉnh theo đối thủ, hàng công mạnh nhất là A, hàng thủ chắc nhất là B.",
    "Người Một (A) dẫn đầu danh sách ghi bàn với 15 bàn.",
  ]);
  // Còn chỗ thì đội lên nhiều nhất được nói trước đội tụt.
  const roomy = leagueStory("vi", facts({ favourite: null, hot: null, cold: null }));
  assert.deepEqual([roomy.length, roomy[2], roomy[3]], [6, "C lên nhiều nhất trong 5 trận qua, từ hạng 9 lên hạng 4.", "D tụt sâu nhất, từ hạng 6 xuống hạng 12."]);
});

test("các nhánh: bằng điểm, mô phỏng nghiêng về đội khác, một đội giữ cả công lẫn thủ, tiếng Anh", () => {
  const out = leagueStory("en", facts({ second: { name: "B", points: 37 }, favourite: { name: "B", p: 0.995, is_leader: false }, drop: { rank: 18, team: { name: "X", points: 14 }, safe: { name: "Y", points: 14 } }, defence: "A", scorer: { name: "One", team: "A", goals: 1 } }));
  assert.equal(out[0], "A lead with 37 points from 16 matches, level on points with B and ahead on tiebreakers.");
  assert.equal(out[1], "The season simulation nevertheless favours B, at >99% for the title.");
  assert.equal(out[2], "At the bottom, X are 18th with 14 points, level with Y in the last safe place.");
  assert.ok(out.includes("On goals adjusted for opponents, A have both the best attack and the best defence."));
  assert.equal(out.at(-1), "One (A) leads the scoring chart with 1 goal.");
  assert.deepEqual(leagueStory("vi", facts({ second: null, favourite: null, drop: null, hot: null, cold: null, climber: null, faller: null, attack: null, scorer: null })), ["A dẫn đầu với 37 điểm sau 16 trận."]);
});

test("rút dữ kiện từ bảng: đầu bảng, mép xuống hạng, phong độ, đội lên xuống", () => {
  const teams: Team[] = [1, 2, 3, 4].map((id) => ({ id, slug: `t${id}`, name: `Đội ${id}`, short_name: `T${id}` }));
  let n = 0;
  const m = (home: number, away: number, hs: number, as: number): Match => ({ id: ++n, round: null, kickoff_at: `2026-08-${String(n).padStart(2, "0")}T12:00:00Z`, kickoff_confirmed: true, status: "finished", home_team_id: home, away_team_id: away, home_score: hs, away_score: as, slug_vi: `m${n}`, slug_en: `m${n}` });
  // Đội 4 thắng ba trận đầu rồi thua liền; đội 1 thua hai trận đầu rồi thắng liền.
  const matches = [m(4, 1, 2, 0), m(4, 2, 1, 0), m(3, 1, 1, 0), m(4, 3, 1, 0), m(1, 2, 3, 0), m(1, 3, 2, 0), m(1, 4, 2, 0), m(2, 4, 1, 0), m(3, 4, 1, 0), m(2, 1, 0, 1), m(1, 3, 4, 0), m(2, 3, 0, 0), m(3, 2, 1, 1), m(4, 1, 0, 1), m(2, 4, 2, 0), m(3, 4, 2, 0)];
  assert.equal(leagueFacts({ teams, matches: [], tiebreakers: null, zones: [], title: [], scorer: null }), null);
  const f = leagueFacts({ teams, matches, tiebreakers: null, zones: [{ key: "relegation", from: 4, to: 4 }], title: [{ team_id: 2, p: 0.1 }, { team_id: 1, p: 0.8 }], scorer: { name: "N", team_id: 1, goals: 9 } })!;
  assert.deepEqual([f.leader, f.second?.name, f.favourite], [{ name: "T1", points: 18, played: 8 }, "T3", { name: "T1", p: 0.8, is_leader: true }]);
  assert.equal(f.drop?.rank, 4);
  assert.ok(f.drop!.safe.points >= f.drop!.team.points);
  assert.deepEqual([f.hot?.name, f.cold?.name, f.scorer], ["T1", "T4", { name: "N", team: "T1", goals: 9 }]);
  assert.ok(f.faller === null || f.faller.name === "T4");
});
