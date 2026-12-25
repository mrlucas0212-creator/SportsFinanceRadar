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

test("trước trận: vị trí, phong độ, Radar AI, điều đáng chú ý", () => {
  assert.deepEqual(matchStory("vi", facts()), [
    "Everton đứng thứ 14 với 18 điểm sau 16 trận; Sunderland đứng thứ 17 với 14 điểm sau 16 trận.",
    "5 trận gần nhất: Everton thắng 2, hoà 1, thua 2; Sunderland thắng 1, hoà 1, thua 3.",
    "Radar AI nghiêng về Everton với 52% khả năng thắng; hoà 24%, Sunderland thắng 24%.",
    "Điều đáng chú ý nhất: khả năng Sunderland xuống hạng là 24% nếu thắng và 49% nếu thua.",
  ]);
  const en = matchStory("en", facts());
  assert.equal(en[0], "Everton are 14th with 18 points from 16 matches; Sunderland are 17th with 14 points from 16 matches.");
  assert.equal(en[2], "Radar AI leans towards Everton at 52% to win; draw 24%, Sunderland win 24%.");
});

test("thiếu dữ kiện thì bỏ câu, không bịa", () => {
  const early = matchStory("vi", facts({ home: side({ rank: null, played: 0, form: [] }), forecast: null, stake: null }));
  assert.deepEqual(early, []);
  const even = matchStory("vi", facts({ forecast: { p_home: 0.36, p_draw: 0.3, p_away: 0.34 }, stake: null }));
  assert.equal(even[2], "Radar AI coi đây là trận cân bằng: Everton thắng 36%, hoà 30%, Sunderland thắng 34%.");
  const away = matchStory("en", facts({ forecast: { p_home: 0.2, p_draw: 0.25, p_away: 0.55 }, home: side({ rank: 1, points: 1, played: 1 }) }));
  assert.ok(away[0]!.startsWith("Everton are 1st with 1 point from 1 match;"));
  assert.equal(away[2], "Radar AI leans towards Sunderland at 55% to win; draw 25%, Everton win 20%.");
});

test("sau trận: kết quả, Radar AI đã nói gì, hệ quả theo đúng nhánh", () => {
  assert.deepEqual(matchStory("vi", facts({ result: { outcome: "away", home_score: 0, away_score: 2 } })), [
    "Sunderland thắng Everton 2–0 trên sân khách.",
    "Trước trận, Radar AI cho kết quả này 24%. Đây là kết quả bất ngờ so với Radar AI.",
    "Theo mô phỏng trước trận, với kết quả này khả năng Sunderland xuống hạng là 24%.",
  ]);
  const home = matchStory("vi", facts({ result: { outcome: "home", home_score: 3, away_score: 1 } }));
  assert.equal(home[1], "Trước trận, Radar AI cho kết quả này 52%, cao nhất trong ba kết quả.");
  assert.ok(home[2]!.endsWith("là 49%."));
  const draw = matchStory("en", facts({ result: { outcome: "draw", home_score: 1, away_score: 1 }, forecast: { p_home: 0.4, p_draw: 0.3, p_away: 0.3 } }));
  assert.deepEqual(draw, ["Everton and Sunderland drew 1–1.", "Before kick-off Radar AI gave this result 30%.", "In the pre-match simulation, this result put Sunderland's chance of relegation at 39%."]);
  assert.equal(matchStory("vi", facts({ forecast: null, stake: null, result: { outcome: "draw", home_score: 0, away_score: 0 } })).length, 1);
});

test("đối đầu công–thủ và tỉ số dễ xảy ra nhất: chỉ nói chỗ lệch khi thật sự lệch", () => {
  const even = matchStory("vi", facts({ stake: null, matchup: { home: { attack: 9, defence: 8 }, away: { attack: 11, defence: 10 }, size: 20 }, topScore: { home: 1, away: 1, p: 0.114 } }));
  assert.ok(even.some((x) => x.includes("hàng công của Everton xếp thứ 9/20") && x.includes("hàng thủ thứ 10 của Sunderland")));
  assert.ok(!even.some((x) => x.startsWith("Chỗ lệch")));
  assert.ok(even.includes("Tỉ số Radar AI cho là dễ xảy ra nhất là 1–1, nhưng cũng chỉ 11%."));
  const gap = matchStory("en", facts({ matchup: { home: { attack: 12, defence: 18 }, away: { attack: 2, defence: 9 }, size: 20 } }));
  assert.ok(gap.includes("The clearest mismatch: Sunderland's attack, 2nd of 20, against Everton's defence, 18th of 20."));
  // Không có bản khoá thì không nói tỉ số; trận đã xong thì không nói đối đầu.
  assert.ok(!matchStory("vi", facts({ forecast: null, topScore: { home: 1, away: 0, p: 0.1 } })).some((x) => x.includes("dễ xảy ra nhất")));
  assert.ok(!matchStory("vi", facts({ result: { outcome: "home", home_score: 2, away_score: 0 }, matchup: { home: { attack: 1, defence: 1 }, away: { attack: 20, defence: 20 }, size: 20 } })).some((x) => x.includes("hàng công")));
});

test("đoạn trước trận dài nhất năm câu: bỏ câu kém quan trọng trước, có chỗ lệch thì thay câu công–thủ dài", () => {
  const full = facts({ matchup: { home: { attack: 9, defence: 8 }, away: { attack: 11, defence: 10 }, size: 20 }, topScore: { home: 1, away: 1, p: 0.114 }, past: { meetings: 6, home_wins: 3, draws: 2, away_wins: 1, since: "2023/24" } });
  const out = matchStory("vi", full);
  assert.equal(out.length, 5);
  assert.ok(out[0]!.startsWith("Everton đứng thứ") && out[1]!.startsWith("Radar AI") && out[2]!.startsWith("Tính theo bàn thắng"));
  assert.equal(out[3], "Ở giải từ mùa 2023/24, hai đội gặp nhau 6 lần: Everton thắng 3, hoà 2, Sunderland thắng 1.");
  assert.ok(out[4]!.startsWith("Điều đáng chú ý nhất") && !out.some((x) => x.includes("trận gần nhất") || x.includes("dễ xảy ra nhất")));
  // Dưới ba lần gặp thì không kể; khi đó câu phong độ được giữ lại.
  const few = matchStory("en", { ...full, past: { meetings: 2, home_wins: 1, draws: 1, away_wins: 0, since: "2025/26" } });
  assert.ok(!few.some((x) => x.includes("have met")) && few.some((x) => x.startsWith("Last 5 matches")));
  const gap = matchStory("vi", facts({ stake: null, matchup: { home: { attack: 12, defence: 18 }, away: { attack: 2, defence: 9 }, size: 20 } }));
  assert.ok(gap.some((x) => x.startsWith("Chỗ lệch rõ nhất")) && !gap.some((x) => x.startsWith("Tính theo bàn thắng")));
});
