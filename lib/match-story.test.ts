import assert from "node:assert/strict";
import { test } from "node:test";
import { matchStory, type StoryFacts } from "./match-story.ts";
import type { Side } from "./match-view.ts";

// Đội và con số là giả.
const side = (over: Partial<Side> = {}): Side => ({ rank: 14, played: 16, points: 18, form: ["win", "loss", "draw", "loss", "win"], goals_for: 20, goals_against: 25, venue: { won: 3, drawn: 2, lost: 3 }, ...over });
const facts = (over: Partial<StoryFacts> = {}): StoryFacts => ({
  names: { home: "Everton", away: "Sunderland" }, home: side(), away: side({ rank: 17, points: 14, form: ["loss", "loss", "draw", "win", "loss"] }),
  forecast: { p_home: 0.52, p_draw: 0.24, p_away: 0.24 },
  stake: { team: "Sunderland", atHome: false, line: { team_id: 2, kind: "relegation", win: 0.24, draw: 0.39, lose: 0.49, swing: 0.25 } },
  result: null, ...over,
});

test("trước trận: vị trí, phong độ, mô hình, điều đáng chú ý", () => {
  assert.deepEqual(matchStory("vi", facts()), [
    "Everton đứng thứ 14 với 18 điểm sau 16 trận; Sunderland đứng thứ 17 với 14 điểm sau 16 trận.",
    "5 trận gần nhất: Everton thắng 2, hoà 1, thua 2; Sunderland thắng 1, hoà 1, thua 3.",
    "Mô hình nghiêng về Everton với 52% khả năng thắng; hoà 24%, Sunderland thắng 24%.",
    "Điều đáng chú ý nhất: khả năng Sunderland xuống hạng là 24% nếu thắng và 49% nếu thua.",
  ]);
  const en = matchStory("en", facts());
  assert.equal(en[0], "Everton are 14th with 18 points from 16 matches; Sunderland are 17th with 14 points from 16 matches.");
  assert.equal(en[2], "The model leans towards Everton at 52% to win; draw 24%, Sunderland win 24%.");
});

test("thiếu dữ kiện thì bỏ câu, không bịa", () => {
  const early = matchStory("vi", facts({ home: side({ rank: null, played: 0, form: [] }), forecast: null, stake: null }));
  assert.deepEqual(early, []);
  const even = matchStory("vi", facts({ forecast: { p_home: 0.36, p_draw: 0.3, p_away: 0.34 }, stake: null }));
  assert.equal(even[2], "Mô hình coi đây là trận cân bằng: Everton thắng 36%, hoà 30%, Sunderland thắng 34%.");
  const away = matchStory("en", facts({ forecast: { p_home: 0.2, p_draw: 0.25, p_away: 0.55 }, home: side({ rank: 1, points: 1, played: 1 }) }));
  assert.ok(away[0]!.startsWith("Everton are 1st with 1 point from 1 match;"));
  assert.equal(away[2], "The model leans towards Sunderland at 55% to win; draw 25%, Everton win 20%.");
});

test("sau trận: kết quả, mô hình đã nói gì, hệ quả theo đúng nhánh", () => {
  assert.deepEqual(matchStory("vi", facts({ result: { outcome: "away", home_score: 0, away_score: 2 } })), [
    "Sunderland thắng Everton 2–0 trên sân khách.",
    "Trước trận, mô hình cho kết quả này 24%. Đây là kết quả bất ngờ so với mô hình.",
    "Theo mô phỏng trước trận, với kết quả này khả năng Sunderland xuống hạng là 24%.",
  ]);
  const home = matchStory("vi", facts({ result: { outcome: "home", home_score: 3, away_score: 1 } }));
  assert.equal(home[1], "Trước trận, mô hình cho kết quả này 52%, cao nhất trong ba kết quả.");
  assert.ok(home[2]!.endsWith("là 49%."));
  const draw = matchStory("en", facts({ result: { outcome: "draw", home_score: 1, away_score: 1 }, forecast: { p_home: 0.4, p_draw: 0.3, p_away: 0.3 } }));
  assert.deepEqual(draw, ["Everton and Sunderland drew 1–1.", "Before kick-off the model gave this result 30%.", "In the pre-match simulation, this result put Sunderland's chance of relegation at 39%."]);
  assert.equal(matchStory("vi", facts({ forecast: null, stake: null, result: { outcome: "draw", home_score: 0, away_score: 0 } })).length, 1);
});
