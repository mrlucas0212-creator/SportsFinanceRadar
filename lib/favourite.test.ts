import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFavourite, teamCards } from "./favourite.ts";
import type { Match, Team } from "./football-view.ts";

// Đội và kết quả là giả, chỉ để kiểm cách ghép thẻ.
const teams: Team[] = [1, 2, 3].map((id) => ({ id, slug: `doi-${id}`, name: `Đội ${id} FC`, short_name: `Đội ${id}` }));
let id = 0;
const game = (home: number, away: number, day: number, score?: [number, number], confirmed = true): Match => ({
  id: ++id, round: "1", kickoff_at: `2027-01-${String(day).padStart(2, "0")}T15:00:00Z`, kickoff_confirmed: confirmed, status: score ? "finished" : "scheduled",
  home_team_id: home, away_team_id: away, home_score: score?.[0] ?? null, away_score: score?.[1] ?? null, slug_vi: `t${id}`, slug_en: `m${id}`,
});

test("giá trị trong bộ nhớ: chỉ nhận đúng dạng slug", () => {
  assert.equal(parseFavourite("arsenal"), "arsenal");
  assert.equal(parseFavourite("1-fc-koln"), "1-fc-koln");
  for (const bad of [null, undefined, "", "Arsenal", "a b", "<script>", "a--b", "x".repeat(81)]) assert.equal(parseFavourite(bad), null);
});

test("thẻ đội: thứ hạng, trận kế tiếp nhìn từ phía đội, trận gần nhất", () => {
  id = 0;
  const matches = [game(1, 2, 1, [2, 0]), game(3, 1, 3, [1, 1]), game(2, 1, 9), game(1, 3, 16, undefined, false)];
  const cards = teamCards([{ key: "premier-league", tiebreakers: null, teams, matches }], (m) => (m === 3 ? { p_home: 0.5, p_draw: 0.3, p_away: 0.2 } : null), "vi");
  assert.equal(cards.length, 3);
  const one = cards.find((c) => c.slug === "doi-1")!;
  assert.deepEqual([one.rank, one.points, one.played, one.league, one.href], [1, 4, 2, "Ngoại hạng Anh", "/vi/doi-bong/doi-1"]);
  assert.deepEqual(one.next, { cup: null, opponent: "Đội 2", home: false, kickoff_at: "2027-01-09T15:00:00Z", confirmed: true, href: "/vi/tran-dau/t3", chance: { win: 20, draw: 30, loss: 50 } });
  assert.deepEqual(one.last, { cup: null, home: "Đội 3", away: "Đội 1", score: "1–1", result: "draw", href: "/vi/tran-dau/t2" });
  const two = cards.find((c) => c.slug === "doi-2")!;
  assert.deepEqual(two.next?.chance, { win: 50, draw: 30, loss: 20 }, "đội chủ nhà đọc xuôi");
  const three = cards.find((c) => c.slug === "doi-3")!;
  assert.deepEqual([three.next?.opponent, three.next?.confirmed, three.next?.chance], ["Đội 1", false, null]);
  assert.equal(teamCards([{ key: "la-liga", tiebreakers: null, teams, matches }], () => null, "en")[0]!.href.startsWith("/en/teams/"), true);
});

test("trận kế tiếp và gần nhất tính cả cúp; thứ hạng chỉ theo giải; đối thủ ngoài giải vẫn có tên", () => {
  id = 0;
  const league = [game(1, 2, 1, [2, 0]), game(1, 3, 16)];
  const cup = { teams: [teams[0]!, { id: 9, slug: "doi-9", name: "Đội 9 FC", short_name: "Đội 9" }], matches: [game(9, 1, 5, [3, 0]), game(1, 9, 12)] };
  const [one, two] = teamCards([{ key: "premier-league", tiebreakers: null, teams, matches: league }], () => null, "en", cup);
  assert.deepEqual([one!.next?.cup, one!.next?.opponent, one!.next?.href, one!.last?.cup, one!.last?.home, one!.last?.result], ["Champions League", "Đội 9", "/en/matches/m4", "Champions League", "Đội 9", "loss"]);
  assert.deepEqual([one!.points, one!.played, one!.form], [3, 1, ["win"]]);
  assert.equal(two!.next, null);
  assert.equal(two!.last?.cup, null);
});
