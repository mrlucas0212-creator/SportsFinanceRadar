import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match } from "./football-view.ts";
import { currentRound, fixturesPath, packFixture, roundId, roundsOf, teamFixturesPath } from "./season-fixtures.ts";

let id = 0;
const m = (round: string | null, day: string, done = false, more: Partial<Match> = {}): Match => ({
  id: ++id, round, kickoff_at: `${day}T15:00:00+00:00`, kickoff_confirmed: true, status: done ? "finished" : "scheduled",
  home_team_id: 1, away_team_id: 2, home_score: done ? 2 : null, away_score: done ? 0 : null, slug_vi: "a-b", slug_en: "a-v-b", ...more,
});

test("vòng xếp theo số chứ không theo chữ, vòng mang tên đứng sau, không trận nào rơi mất", () => {
  const all = [m("10", "2026-10-10"), m("2", "2026-08-20", true), m("Play-off", "2027-05-20"), m(null, "2027-06-01"), m("2", "2026-08-19", true)];
  const rounds = roundsOf(all);
  assert.deepEqual(rounds.map((r) => r.round), ["2", "10", "Play-off", null]);
  assert.deepEqual(rounds.map((r) => r.done), [2, 0, 0, 0]);
  assert.equal(rounds.flatMap((r) => r.matches).length, all.length);
  assert.ok(rounds[0]!.matches[0]!.kickoff_at < rounds[0]!.matches[1]!.kickoff_at);
});

test("vòng sắp đá: trận đá bù của vòng cũ không kéo người đọc về vòng cũ", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  const old = [m("17", "2026-12-12", true), m("17", "2026-12-12", true), m("17", "2027-02-10")];
  assert.equal(currentRound(roundsOf([...old, m("19", "2026-12-30"), m("20", "2027-01-03")]), now), "19");
  assert.equal(currentRound(roundsOf(old), now), "17", "chỉ còn trận đá bù thì về vòng đó");
  assert.equal(currentRound(roundsOf([m("38", "2026-05-20", true)]), now), null, "mùa đã xong");
});

test("đường dẫn và chỗ của vòng riêng cho từng ngôn ngữ", () => {
  assert.equal(fixturesPath("vi", "premier-league"), "/vi/ngoai-hang-anh/lich-thi-dau");
  assert.equal(teamFixturesPath("en", "premier-league", "arsenal"), "/en/premier-league/fixtures?team=arsenal");
  assert.deepEqual([roundId("vi", "19"), roundId("en", "Play-off Final"), roundId("vi", null)], ["vong-19", "matchday-play-off-final", "vong-0"]);
});

test("dòng gửi xuống: trận xong mà thiếu tỉ số không được coi là đã xong", () => {
  assert.deepEqual(packFixture("vi", m("1", "2026-08-20", true)).slice(4), [1, 2, "2–0", "a-b"]);
  assert.deepEqual(packFixture("en", m("1", "2026-08-20", true, { home_score: null, away_score: null })).slice(5), [0, "", "a-v-b"]);
  assert.deepEqual(packFixture("vi", m("1", "2026-08-20", false, { status: "postponed" }))[5], 3);
});
