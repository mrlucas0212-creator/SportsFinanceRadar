import assert from "node:assert/strict";
import { test } from "node:test";
import { fanLeagues } from "../../lib/fan-day.ts";
import type { Match, Team } from "../../lib/football-view.ts";
import { COMPETITIONS } from "./competitions.ts";

const teams: Team[] = [1, 2].map((id) => ({ id, slug: `doi-${id}`, name: `Đội ${id} FC`, short_name: `Đội ${id}` }));
const NOW = Date.parse("2027-01-05T10:00:00Z");
const game = (kickoff_at: string): Match => ({ id: 1, round: "1", kickoff_at, kickoff_confirmed: true, status: "scheduled", home_team_id: 1, away_team_id: 2, home_score: null, away_score: null, slug_vi: "t1", slug_en: "m1" });

test("ngày đá tính theo cùng múi giờ với bài đọc ngày đã khoá", () => {
  const KEY: Record<string, string> = { PL: "premier-league", PD: "la-liga", SA: "serie-a", BL1: "bundesliga", FL1: "ligue-1", ELC: "championship", DED: "eredivisie", PPL: "primeira-liga", BSA: "brasileirao" };
  // 23:30 và 22:30 UTC rơi vào hai ngày khác nhau tuỳ múi giờ, nên lệch múi giờ là lộ ra.
  for (const c of COMPETITIONS.filter((x) => KEY[x.code])) for (const at of ["2027-07-06T22:30:00Z", "2027-01-06T23:30:00Z", "2027-01-07T02:30:00Z"]) {
    const [league] = fanLeagues([{ key: KEY[c.code] as "la-liga", teams, matches: [game(at)] }], "vi", NOW);
    const { year, month, day } = league!.teams[0]!.games[0]!.date;
    assert.equal(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`, new Intl.DateTimeFormat("en-CA", { timeZone: c.zone }).format(new Date(at)), c.code);
  }
});
