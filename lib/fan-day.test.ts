import assert from "node:assert/strict";
import { test } from "node:test";
import { fanDay, fanDayText, fanLeagues } from "./fan-day.ts";
import type { Match, Team } from "./football-view.ts";
import { LOCALES } from "./i18n.ts";

// Đội và lịch đều là giả.
const teams: Team[] = [1, 2, 3].map((id) => ({ id, slug: `doi-${id}`, name: `Đội ${id} FC`, short_name: `Đội ${id}` }));
let id = 0;
const game = (home: number, away: number, kickoff_at: string, status: Match["status"] = "scheduled", kickoff_confirmed = true): Match => ({
  id: ++id, round: "1", kickoff_at, kickoff_confirmed, status, home_team_id: home, away_team_id: away, home_score: null, away_score: null, slug_vi: `t${id}`, slug_en: `m${id}`,
});
const NOW = Date.parse("2027-01-05T10:00:00Z");

test("lịch gửi xuống trình duyệt: một trận, thêm trận sau khi trận đầu sắp đá; giải hết trận thì vắng mặt", () => {
  id = 0;
  const matches = [game(1, 2, "2027-01-06T23:30:00Z"), game(1, 3, "2027-01-12T15:00:00Z"), game(2, 3, "2027-01-20T00:00:00Z", "scheduled", false)];
  const [league, ...rest] = fanLeagues([{ key: "la-liga", teams, matches }, { key: "brasileirao", teams, matches: [] }], "vi", NOW);
  assert.equal(rest.length, 0);
  assert.deepEqual(league!.teams.map((t) => [t.slug, t.games.length]), [["doi-1", 2], ["doi-2", 2], ["doi-3", 1]]);
  assert.deepEqual(league!.teams[0]!.games[0], { opponent: "Đội 2", home: true, kickoff_at: "2027-01-06T23:30:00Z", confirmed: true, href: "/vi/tran-dau/t1", date: { year: 2027, month: 1, day: 7 } }, "23:30 UTC đã sang ngày 7 ở Madrid");
  assert.deepEqual(league!.teams[1]!.games[1]!.date, { year: 2027, month: 1, day: 20 }, "chưa chốt giờ thì đọc ngày theo UTC");
});

test("bài đọc theo ngày đá: hôm nay hay ngày tới, và tự sang trận sau khi trận đầu đã xong", () => {
  id = 0;
  const [league] = fanLeagues([{ key: "premier-league", teams, matches: [game(1, 2, "2027-01-05T19:00:00Z"), game(3, 1, "2027-01-09T15:00:00Z")] }], "vi", NOW);
  const games = league!.teams[0]!.games, birth = { year: 1996, month: 7, day: 1 };
  const read = fanDay(birth, games, NOW, "Europe/London")!;
  assert.deepEqual([read.game.opponent, read.today], ["Đội 2", true]);
  assert.equal(fanDay(birth, games, NOW, "Asia/Ho_Chi_Minh")!.today, false, "2 giờ sáng hôm sau ở Việt Nam");
  assert.equal(fanDay(birth, games, Date.parse("2027-01-05T20:30:00Z"), "UTC")!.game.opponent, "Đội 2", "đang đá");
  assert.equal(fanDay(birth, games, Date.parse("2027-01-05T22:00:00Z"), "UTC")!.game.opponent, "Đội 3");
  assert.equal(fanDay(birth, games, Date.parse("2027-01-10T00:00:00Z"), "UTC"), null);
});

test("đủ lời cho mọi quan hệ và mọi ngày cá nhân, có cả hai vế", () => {
  for (const locale of LOCALES) {
    const { readings, tasks } = fanDayText(locale);
    for (const r of Object.values(readings)) assert.ok(r.fit && r.trip);
    for (let n = 1; n <= 9; n++) assert.ok(tasks[n], `${locale} ${n}`);
  }
});

test("trận cúp đá trước trận giải thì là ngày đấu tới, ngày tính theo giờ Trung Âu", () => {
  id = 0;
  const cup = { teams: [...teams.slice(0, 1), { ...teams[1]!, id: 9, short_name: "Đội 9" }], matches: [game(9, 1, "2027-01-07T20:00:00Z")] };
  const [league] = fanLeagues([{ key: "premier-league", teams, matches: [game(1, 2, "2027-01-10T15:00:00Z")] }], "en", NOW, cup);
  assert.deepEqual(league!.teams[0]!.games[0], { cup: "Champions League", opponent: "Đội 9", home: false, kickoff_at: "2027-01-07T20:00:00Z", confirmed: true, href: "/en/matches/m1", date: { year: 2027, month: 1, day: 7 } });
  assert.equal("cup" in league!.teams[1]!.games[0]!, false);
});
