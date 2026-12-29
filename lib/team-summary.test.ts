import assert from "node:assert/strict";
import { test } from "node:test";
import { teamStory, type TeamFacts } from "./team-summary.ts";

// Đội và con số là giả.
const facts = (over: Partial<TeamFacts> = {}): TeamFacts => ({
  name: "Đội A", size: 20, rank: 6, points: 28, played: 16, form: ["win", "win", "draw", "loss", "win"],
  ranks: [12, 11, 11, 10, 10, 9, 9, 8, 7, 6], strength: { attack_rank: 3, defence_rank: 12 }, venue: { home_rank: 2, away_rank: 13 },
  scorer: { name: "Người Một", goals: 9, team_goals: 27 }, next: { opponent: "Đội B", opponent_rank: 17, at_home: false }, ...over,
});

test("đủ dữ kiện: bảy câu theo thứ tự, mỗi số lấy đúng chỗ", () => {
  assert.deepEqual(teamStory("vi", facts()), [
    "Đội A đứng thứ 6/20 với 28 điểm sau 16 trận.",
    "So với 5 trận trước, đội đã lên 4 bậc, từ hạng 10 lên hạng 6.",
    "5 trận gần nhất ở giải: thắng 3, hoà 1, thua 1.",
    "Tính theo bàn thắng đã chỉnh theo đối thủ, hàng công xếp thứ 3/20 và hàng thủ xếp thứ 12/20: đội dựa vào hàng công nhiều hơn.",
    "Đội đá sân nhà tốt hơn hẳn sân khách: hạng 2 nếu chỉ tính sân nhà, hạng 13 nếu chỉ tính sân khách.",
    "Người Một ghi nhiều nhất với 9 bàn, bằng 33% trong 27 bàn của đội.",
    "Trận tới ở giải: làm khách của Đội B, đội đang đứng thứ 17.",
  ]);
});

test("tiếng Anh có khuôn riêng: số thứ tự và số ít, số nhiều", () => {
  const out = teamStory("en", facts({ rank: 1, points: 1, played: 1, ranks: [3, 2, 3, 3, 3, 3, 3], scorer: { name: "One", goals: 1, team_goals: 3 }, strength: { attack_rank: 11, defence_rank: 2 }, venue: { home_rank: 15, away_rank: 4 }, next: { opponent: "B", opponent_rank: 22, at_home: true } }));
  assert.equal(out[0], "Đội A are 1st of 20 with 1 point from 1 match.");
  assert.equal(out[1], "Compared with 5 matches ago they have dropped 1 place, from 2nd to 3rd.");
  assert.ok(out.includes("On goals adjusted for opponents, the attack ranks 11th of 20 and the defence 2nd of 20: the side leans more on its defence."));
  assert.ok(out.includes("They are far better away than at home: 15th on home matches alone, 4th on away matches alone."));
  assert.ok(out.includes("One is the top scorer with 1 goal, 33% of the team's 3."));
  assert.equal(out.at(-1), "Next in the league: at home to B, who are 22nd.");
});

test("thiếu hoặc không nổi bật thì bỏ, không bịa", () => {
  assert.deepEqual(teamStory("vi", facts({ played: 0 })), []);
  const plain = teamStory("vi", facts({ ranks: [6, 6, 6], form: ["win", "loss"], strength: { attack_rank: 8, defence_rank: 10 }, venue: { home_rank: 5, away_rank: 9 }, scorer: { name: "X", goals: 3, team_goals: 27 }, next: null }));
  assert.deepEqual(plain, [
    "Đội A đứng thứ 6/20 với 28 điểm sau 16 trận.",
    "Tính theo bàn thắng đã chỉnh theo đối thủ, hàng công xếp thứ 8/20 và hàng thủ xếp thứ 10/20.",
    "X ghi nhiều nhất với 3 bàn.",
  ]);
  assert.ok(teamStory("vi", facts({ ranks: [1, 2, 3, 4, 5, 6, 6, 6, 6, 6, 6] })).includes("Đội giữ nguyên hạng 6 so với 5 trận trước."));
  // Cầu thủ vừa chuyển đội có nhiều bàn hơn cả đội mới: không tính tỉ trọng. Không có số ghi bàn hay công–thủ thì bỏ câu.
  assert.ok(teamStory("vi", facts({ scorer: { name: "Y", goals: 9, team_goals: 5 } })).includes("Y ghi nhiều nhất với 9 bàn."));
  assert.equal(teamStory("vi", facts({ scorer: null, strength: null, venue: null })).length, 4);
});
