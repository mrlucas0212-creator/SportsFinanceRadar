import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceRows, cupMatchText, lastOuting } from "./cup-match.ts";
import { cupRound } from "./cup-view.ts";
import type { Match } from "./football-view.ts";
import { LOCALES } from "./i18n.ts";

// Lịch và con số đều là giả.
let id = 0;
const game = (home: number, away: number, kickoff_at: string, more: Partial<Match> = {}): Match => ({
  id: ++id, round: "7", kickoff_at, kickoff_confirmed: true, status: "scheduled", home_team_id: home, away_team_id: away, home_score: null, away_score: null, slug_vi: `t${id}`, slug_en: `m${id}`, ...more,
});

test("tên vòng: lượt phân hạng, vòng đấu loại, vòng lạ thì không đoán", () => {
  assert.deepEqual(["7", "last-16", "final", "vong-la", null].map((round) => cupRound("vi", { round })), ["Lượt 7", "Vòng 1/8", "Chung kết", null, null]);
  assert.equal(cupRound("en", { round: "playoffs" }), "Knockout play-offs");
});

test("ngày nghỉ: lấy trận gần nhất ở cả hai đấu trường, kể cả trận sắp đá; bỏ trận hoãn, không đoán khi chưa chốt giờ", () => {
  const match = game(1, 2, "2027-01-20T20:00:00Z");
  const cup = [match, game(3, 1, "2026-12-09T20:00:00Z", { status: "finished" }), game(1, 4, "2027-01-27T20:00:00Z")];
  const league = [game(1, 5, "2027-01-16T15:00:00Z"), game(1, 6, "2027-01-18T20:00:00Z", { status: "postponed" })];
  const lists = [{ competition: "Cúp", matches: cup }, { competition: "Giải", matches: league }];
  assert.deepEqual(lastOuting(lists, 1, match), { days: 4, competition: "Giải" });
  assert.equal(lastOuting(lists, 2, match), null);
  assert.equal(lastOuting([{ competition: "Giải", matches: [game(1, 5, "2027-01-17T00:00:00Z", { kickoff_confirmed: false })] }, ...lists], 1, match), null);
});

test("mốc còn tranh: theo vòng của trận, bỏ mốc mô phỏng không còn tính, thiếu một đội thì không hiện", () => {
  const teams = [{ team_id: 1, top8: 0.6, top24: 1, title: 0.1, quarter: 0.4 }, { team_id: 2, top8: 0, top24: 0.3, title: 0, quarter: 0 }];
  assert.deepEqual(chanceRows({ round: "7", home_team_id: 2, away_team_id: 1 }, teams).map((r) => [r.key, r.home, r.away]), [["top8", 0, 0.6], ["top24", 0.3, 1], ["title", 0, 0.1]]);
  assert.deepEqual(chanceRows({ round: "last-16", home_team_id: 1, away_team_id: 2 }, teams).map((r) => r.key), ["quarter", "title"]);
  assert.deepEqual(chanceRows({ round: "7", home_team_id: 1, away_team_id: 9 }, teams), []);
});

test("chữ hai ngôn ngữ: số ít, số nhiều, số thứ tự", () => {
  for (const l of LOCALES) assert.match(cupMatchText(l).trust({ matches: 511, seasons: "2022–2026", accuracy: 0.575, baseline_accuracy: 0.503 }), /511.*5[78]%.*50%/);
  assert.equal(cupMatchText("en").outing("A", { days: 1, competition: "X" }), "A: 1 day since the previous match (X).");
  assert.equal(cupMatchText("en").standing("A", "La Liga", 11, 1, 1), "A (La Liga): 11th, 1 point from 1 match.");
});
