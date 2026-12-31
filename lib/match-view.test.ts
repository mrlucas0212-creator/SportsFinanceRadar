import assert from "node:assert/strict";
import { test } from "node:test";
import type { Match, Team } from "./football-view.ts";
import { after, before, brier, matchPath, meetings, outcomeOf, percents, rangeRows, rankSettled, restDays, shareOf, sideSummary } from "./match-view.ts";

// Đội và tỉ số giả.
const teams: Team[] = [1, 2, 3].map((id) => ({ id, slug: `d${id}`, name: `Đội ${id}`, short_name: `D${id}` }));
let id = 0;
const game = (home: number, away: number, day: number, score?: [number, number]): Match => ({
  id: ++id, round: "1", kickoff_at: `2027-01-${String(day).padStart(2, "0")}T15:00:00Z`, kickoff_confirmed: true, status: score ? "finished" : "scheduled", home_team_id: home, away_team_id: away,
  home_score: score?.[0] ?? null, away_score: score?.[1] ?? null, slug_vi: `a-b-${day}`, slug_en: `a-vs-b-${day}`,
});

test("khoảng 90%: ôm lấy con số đang hiện; bản khoá cũ không có thì không hiện", () => {
  const p = { p_home: 0.185, p_draw: 0.2185, p_away: 0.5965 };
  assert.equal(rangeRows({ ...p, reasons: {} }), null);
  // 60% là số đã làm tròn; khoảng 0,52–0,594 làm tròn thành 52–59 vẫn phải chứa 60.
  assert.deepEqual(rangeRows({ ...p, reasons: { range: { home: [0.121, 0.268], draw: [0.19, 0.243], away: [0.52, 0.594] } } }), [
    { key: "home", p: 18, low: 12, high: 27 }, { key: "draw", p: 22, low: 19, high: 24 }, { key: "away", p: 60, low: 52, high: 60 },
  ]);
});

test("phần trăm luôn cộng đúng 100", () => {
  assert.deepEqual(percents([1 / 3, 1 / 3, 1 / 3]), [34, 33, 33]);
  assert.deepEqual(percents([0.555, 0.225, 0.22]), [56, 22, 22]);
  assert.deepEqual(percents([0.006, 0.497, 0.497]), [0, 50, 50]);
  assert.deepEqual(percents([1, 0, 0]), [100, 0, 0]);
});

test("điểm Brier: đoán chắc và đúng là 0, chắc và sai là 2", () => {
  assert.equal(brier({ p_home: 1, p_draw: 0, p_away: 0 }, "home"), 0);
  assert.equal(brier({ p_home: 1, p_draw: 0, p_away: 0 }, "away"), 2);
  assert.ok(Math.abs(brier({ p_home: 0.5, p_draw: 0.3, p_away: 0.2 }, "draw") - 0.78) < 1e-12);
  assert.equal(shareOf({ p_home: 0.5, p_draw: 0.3, p_away: 0.2 }, "away"), 0.2);
});

test("số liệu trước trận không được dùng kết quả của chính trận đó hay trận sau", () => {
  const ms = [game(1, 2, 1, [2, 0]), game(2, 1, 3, [1, 1]), game(1, 3, 5, [0, 1]), game(1, 2, 7, [4, 4]), game(3, 1, 9, [0, 5])];
  const target = ms[3]!;
  const prior = before(ms, target);
  assert.equal(prior.length, 3);
  const home = sideSummary(teams, prior, 1, true);
  assert.deepEqual([home.played, home.points, home.goals_for, home.goals_against], [3, 4, 3, 2]);
  assert.deepEqual(home.venue, { won: 1, drawn: 0, lost: 1 });
  assert.deepEqual(home.form, ["win", "draw", "loss"]);
  assert.deepEqual(sideSummary(teams, prior, 2, false).venue, { won: 0, drawn: 0, lost: 1 });
  assert.deepEqual(meetings(prior, 2, 1).map((m) => m.kickoff_at.slice(8, 10)), ["03", "01"]);
  assert.equal(sideSummary(teams, [], 1, true).rank, null);
});

test("hạng trước trận không tính trận cùng tối còn đang đá; hạng sau trận chỉ chắc khi các trận muộn hơn không làm đổi", () => {
  const at = (g: Match, time: string): Match => ({ ...g, kickoff_at: `2027-01-20T${time}:00Z` });
  const early = at(game(1, 2, 20, [1, 0]), "17:30"), overlap = at(game(2, 3, 20, [5, 0]), "19:30"), target = at(game(1, 3, 20, [0, 1]), "20:15"), late = at(game(2, 1, 20, [6, 0]), "21:00");
  const all = [early, overlap, target, late];
  assert.deepEqual(before(all, target), [early]);
  assert.deepEqual(before(all, overlap), [early], "xong đúng hai giờ trước thì được tính");
  assert.deepEqual(after(all, target), [early, overlap, target]);
  const rank = (id: number) => (played: Match[]) => sideSummary(teams, played, id, true).rank;
  assert.equal(rankSettled([early, overlap, target], target, rank(1)), true, "không còn trận nào sau đó");
  // Đội 1 và 3 cùng ba điểm; trận muộn đội 1 thua đậm nên tụt xuống sau đội 3.
  assert.equal(rank(1)(after(all, target)), 2);
  assert.equal(rankSettled(all, target, rank(1)), false);
  assert.equal(rankSettled(all, target, rank(2)), true, "đội 2 đứng đầu cả trước lẫn sau trận muộn");
  assert.equal(rankSettled([...all.slice(0, 3), { ...late, status: "scheduled", home_score: null, away_score: null }], target, rank(2)), false, "trận muộn chưa đá thì chưa biết");
  assert.equal(rankSettled([...all.slice(0, 3), { ...late, status: "postponed", home_score: null, away_score: null }], target, rank(2)), true);
});

test("kết quả và đường dẫn theo ngôn ngữ", () => {
  assert.equal(outcomeOf(game(1, 2, 1, [0, 0])), "draw");
  assert.equal(outcomeOf(game(1, 2, 1, [0, 3])), "away");
  assert.equal(outcomeOf(game(1, 2, 1)), null);
  const m = game(1, 2, 4);
  assert.deepEqual([matchPath("vi", m), matchPath("en", m)], ["/vi/tran-dau/a-b-4", "/en/matches/a-vs-b-4"]);
});

test("ngày nghỉ: số ngày trọn từ trận gần nhất của đội", () => {
  const m = (id: number, home: number, away: number, at: string) => ({ id, round: null, kickoff_at: at, kickoff_confirmed: true, status: "finished" as const, home_team_id: home, away_team_id: away, home_score: 1, away_score: 0, slug_vi: `a${id}`, slug_en: `a${id}` });
  const prior = [m(1, 1, 2, "2026-12-20T15:00:00Z"), m(2, 3, 1, "2026-12-23T20:00:00Z")];
  assert.equal(restDays(prior, 1, "2026-12-26T15:00:00Z"), 2); // 2 ngày 19 giờ
  assert.equal(restDays(prior, 2, "2026-12-26T15:00:00Z"), 6);
  assert.equal(restDays(prior, 9, "2026-12-26T15:00:00Z"), null);
  // Trận đã lên lịch mà chưa đá cũng tính; trận hoãn thì không; chưa chốt giờ thì không đoán.
  const ahead = { ...m(3, 1, 4, "2027-01-05T20:00:00Z"), status: "scheduled" as const, home_score: null, away_score: null };
  assert.equal(restDays([...prior, ahead], 1, "2027-01-09T15:00:00Z"), 3);
  assert.equal(restDays([...prior, { ...ahead, status: "postponed" as const }], 1, "2027-01-09T15:00:00Z"), 16);
  assert.equal(restDays([...prior, { ...ahead, kickoff_confirmed: false }], 1, "2027-01-09T15:00:00Z"), null);
});

test("lịch sử đối đầu các mùa trước: tính theo hai đội của trận hôm nay, tách riêng sân của chủ nhà", async () => {
  const { pastSummary } = await import("./match-view.ts");
  const r = (season_year: number, played_on: string, home_team_id: number, away_team_id: number, home_score: number, away_score: number) => ({ season_year, played_on, home_team_id, away_team_id, home_score, away_score });
  const all = [r(2023, "2023-10-01", 1, 2, 2, 0), r(2023, "2024-03-01", 2, 1, 1, 1), r(2024, "2024-09-01", 2, 1, 3, 1), r(2025, "2025-11-01", 1, 2, 0, 1), r(2025, "2025-12-01", 1, 3, 5, 0)];
  const s = pastSummary(all, 1, 2)!;
  assert.deepEqual([s.rows.map((x) => x.played_on), s.home_wins, s.draws, s.away_wins, s.home_goals, s.away_goals, s.here, s.first_year],
    [["2025-11-01", "2024-09-01", "2024-03-01", "2023-10-01"], 1, 1, 2, 4, 5, { played: 2, won: 1, drawn: 0, lost: 1 }, 2023]);
  // Đổi vai chủ khách thì số đổi chiều; chưa gặp thì null.
  assert.deepEqual([pastSummary(all, 2, 1)!.home_wins, pastSummary(all, 2, 1)!.here], [2, { played: 2, won: 1, drawn: 1, lost: 0 }]);
  assert.equal(pastSummary(all, 2, 3), null);
});
