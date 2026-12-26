import assert from "node:assert/strict";
import { test } from "node:test";
import { matchPreview, previewTime } from "./match-preview.ts";
import type { StoryFacts } from "./match-story.ts";
import type { Side } from "./match-view.ts";

// Đội và con số là giả.
const side = (over: Partial<Side> = {}): Side => ({ rank: 14, played: 16, points: 18, form: ["win", "loss", "draw", "loss", "win"], goals_for: 20, goals_against: 25, venue: { won: 3, drawn: 2, lost: 3 }, ...over });
const facts = (over: Partial<StoryFacts> = {}): StoryFacts => ({
  names: { home: "Everton", away: "Sunderland" }, home: side(), away: side({ rank: 17, points: 14 }),
  forecast: { p_home: 0.52, p_draw: 0.24, p_away: 0.24 }, stake: null, result: null,
  matchup: { home: { attack: 12, defence: 18 }, away: { attack: 2, defence: 9 }, size: 20 }, ...over,
});
const none = { schedule: [], runs: [], luck: [], pending: true };

test("chỉ có khi còn dưới 96 giờ, đã chốt giờ, và trận không hoãn hay huỷ", () => {
  const m = { kickoff_at: "2026-12-26T12:30:00Z", kickoff_confirmed: true, status: "scheduled" }, t = Date.parse(m.kickoff_at), h = 3_600_000;
  assert.deepEqual([97, 96, 1, -1].map((x) => previewTime(m, t - x * h)), [false, true, true, true]);
  assert.equal(previewTime({ ...m, kickoff_confirmed: false }, t - h), false);
  for (const status of ["postponed", "cancelled", "finished"]) assert.equal(previewTime({ ...m, status }, t - h), false, status);
});

test("trước giờ khoá thì nói rõ khi nào có số; khoá rồi thì tự có số và nêu điều chưa tính", () => {
  const early = matchPreview("vi", facts({ forecast: null }), none).find((b) => b.title === "Radar AI nói gì")!;
  assert.ok(early.lines.length === 1 && early.lines[0]!.includes("96 giờ"));
  assert.ok(!matchPreview("vi", facts({ forecast: null }), { ...none, pending: false }).some((b) => b.title === "Radar AI nói gì"), "giải chỉ có số liệu thì không hứa con số");
  const late = matchPreview("vi", facts(), none).find((b) => b.title === "Radar AI nói gì")!;
  assert.ok(late.lines[0]!.includes("52%") && late.lines.at(-1)!.includes("chấn thương"));
});

test("quá ít điều để nói thì để trống, có kết quả rồi thì không còn là nhận định trước trận", () => {
  assert.deepEqual(matchPreview("vi", facts({ home: side({ rank: null, played: 0, form: [] }), matchup: null }), none), []);
  assert.deepEqual(matchPreview("en", facts({ result: { outcome: "home", home_score: 1, away_score: 0 } }), none), []);
  assert.deepEqual(matchPreview("en", facts(), { ...none, schedule: ["Everton rest."] }).map((b) => b.title), ["Where the teams stand", "What could decide it", "What Radar AI says"]);
});
