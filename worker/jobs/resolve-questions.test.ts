import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLeagueRules } from "../../packages/engine/rules/league.ts";
import { createFootballDataOrg } from "../ingest/football-data-org/client.ts";
import { COMPETITIONS } from "./ingest-football.ts";
import type { DbMatch } from "./predict-matches.ts";
import { finalSlots, resolveQuestions, stageWinners, type ResolveStore } from "./resolve-questions.ts";

// Đội và tỉ số đều là giả.
const RULES = { schema_version: 1, points: { win: 3, draw: 1, loss: 0 }, tiebreakers: ["points", "goal_diff", "goals_for"], deductions: [],
  slots: [{ label_key: "title", from_rank: 1, to_rank: 1 }, { label_key: "top4", from_rank: 1, to_rank: 2 }, { label_key: "relegation", from_rank: 4, to_rank: 4 }] };
const TEAMS = [1, 2, 3, 4];
/** Vòng tròn hai lượt; đội số nhỏ luôn thắng 2–0 nên thứ hạng là 1, 2, 3, 4. */
const season = (finished = 12, lastKickoff = "2027-05-20T15:00:00Z"): DbMatch[] => {
  let id = 0;
  return TEAMS.flatMap((h) => TEAMS.filter((a) => a !== h).map((a) => {
    const played = ++id <= finished;
    return { id, round: String(id), home_team_id: h, away_team_id: a, kickoff_at: id === 12 ? lastKickoff : "2026-09-01T15:00:00Z", status: played ? "finished" : "scheduled", home_score: played ? (h < a ? 2 : 0) : null, away_score: played ? (h < a ? 0 : 2) : null } as DbMatch;
  }));
};
const provider = createFootballDataOrg({ api_key: "k", acquire: async () => {}, fetch: async () => { throw new Error("không được gọi mạng"); } });
function setup(matches: DbMatch[], open = ["title", "top4", "relegation"], migrated = true) {
  const calls: Record<string, number[]>[] = [];
  const store: ResolveStore = {
    seasonId: async () => 7, matches: async () => matches, rules: async () => RULES, openQuestionKinds: async () => open,
    resolveQuestions: async (_s, winners) => (migrated ? (calls.push(winners), Object.keys(winners).length) : null),
  };
  return { store, calls };
}
const run = (s: ReturnType<typeof setup>, now = "2027-06-01T00:00:00Z") => resolveQuestions({ store: s.store, provider, competitions: COMPETITIONS.slice(0, 1), now: new Date(now), log: () => {} });
const flat = (rows: DbMatch[]) => rows.map((m) => ({ home_team_id: m.home_team_id, away_team_id: m.away_team_id, home_score: m.home_score!, away_score: m.away_score! }));

test("mùa đã xong: đóng mọi câu hỏi còn mở bằng bảng xếp hạng cuối", async () => {
  const s = setup(season());
  assert.deepEqual(await run(s), { warnings: [] });
  assert.deepEqual(s.calls, [{ title: [1], top4: [1, 2], relegation: [4] }]);
});

test("còn trận chưa đá, vừa đá xong chưa đủ hai ngày, hoặc không còn câu hỏi mở: không làm gì", async () => {
  for (const s of [setup(season(11)), setup(season(), []), setup(season(12, "2027-05-31T15:00:00Z"))]) {
    assert.deepEqual(await run(s), { warnings: [] });
    assert.equal(s.calls.length, 0);
  }
});

test("chỉ gửi những câu hỏi còn mở", async () => {
  const s = setup(season(), ["relegation"]);
  await run(s);
  assert.deepEqual(s.calls, [{ relegation: [4] }]);
});

test("hai đội bằng nhau ở mọi tiêu chí vắt qua ranh giới suất: không đoán, báo cho người", () => {
  // Đội 1 và 2 chỉ gặp nhau, hoà cả hai lượt với cùng tỉ số: bằng nhau hoàn toàn.
  const tie = [{ home_team_id: 1, away_team_id: 2, home_score: 1, away_score: 1 }, { home_team_id: 2, away_team_id: 1, home_score: 1, away_score: 1 }];
  const out = finalSlots([1, 2], tie, parseLeagueRules({ ...RULES, slots: [{ label_key: "title", from_rank: 1, to_rank: 1 }, { label_key: "top4", from_rank: 1, to_rank: 2 }] }));
  assert.deepEqual(out, { winners: { top4: [1, 2] }, undecided: ["title"] });
});

test("bảng xếp hạng không quyết được thì cảnh báo và vẫn đóng các câu còn lại", async () => {
  const rows = season().map((m) => ((m.home_team_id === 3 && m.away_team_id === 4) || (m.home_team_id === 4 && m.away_team_id === 3) ? { ...m, home_score: 1, away_score: 1 } : m));
  // Đội 3 và 4 hoà nhau hai lượt và thua mọi trận khác với cùng tỉ số: suất xuống hạng (hạng 4) không quyết được.
  assert.deepEqual(finalSlots(TEAMS, flat(rows), parseLeagueRules(RULES)).undecided, ["relegation"]);
  const s = setup(rows);
  const out = await run(s);
  assert.equal(out.warnings.length, 1);
  assert.match(out.warnings[0]!, /relegation/);
  assert.deepEqual(s.calls, [{ title: [1], top4: [1, 2] }]);
});

test("cơ sở dữ liệu chưa có migration: cảnh báo, không lỗi", async () => {
  const out = await run(setup(season(), undefined, false));
  assert.match(out.warnings[0]!, /0039/);
});

test("Serie A: bằng điểm ở ranh giới suất thì chờ trận quyết định, không chốt theo đối đầu", () => {
  const rules = parseLeagueRules({ ...RULES, tiebreakers: ["points", "head_to_head_points", "head_to_head_goal_diff", "goal_diff"], playoff: { tie_decider: true } });
  // Đội 2 thắng đội 1 một lượt với tỉ số nhỏ hơn: hai đội cùng 15 điểm, đội 1 hơn hiệu số đối đầu.
  const rows = flat(season()).map((m) => (m.home_team_id === 2 && m.away_team_id === 1 ? { ...m, home_score: 1, away_score: 0 } : m));
  assert.deepEqual(finalSlots(TEAMS, rows, { ...rules, tie_decider: false }).winners.title, [1], "luật thường: đối đầu quyết");
  const none = finalSlots(TEAMS, rows, rules);
  assert.deepEqual([none.undecided, none.winners.top4, none.winners.relegation], [["title"], [1, 2], [4]]);
  const game = (home_score: number, away_score: number) => finalSlots(TEAMS, rows, rules, [{ home_team_id: 1, away_team_id: 2, home_score, away_score }]);
  assert.deepEqual([game(2, 1).winners.title, game(0, 1).winners.title, game(1, 1).undecided], [[1], [2], ["title"]]);
});

test("Serie A: trận quyết định không cộng vào bảng xếp hạng", async () => {
  const rows = season().map((m) => (m.home_team_id === 2 && m.away_team_id === 1 ? { ...m, home_score: 1, away_score: 0 } : m));
  const decider = { ...rows[0]!, id: 99, round: "decider", home_team_id: 1, away_team_id: 2, home_score: 0, away_score: 1 } as DbMatch;
  const s = setup([...rows, decider]);
  s.store.rules = async () => ({ ...RULES, playoff: { tie_decider: true } });
  assert.deepEqual(await run(s), { warnings: [] });
  assert.deepEqual(s.calls, [{ title: [2], top4: [2, 1], relegation: [4] }]);
});

test("cúp: chặng đấu loại chỉ chốt khi đủ mặt đội; chung kết hoà thì chờ người", () => {
  const ko = (round: string, home: number, away: number, score: [number, number] | null = null) => ({ id: home * 100 + away, round, home_team_id: home, away_team_id: away, kickoff_at: "2027-04-01T19:00:00Z", status: score ? "finished" : "scheduled", home_score: score?.[0] ?? null, away_score: score?.[1] ?? null }) as DbMatch;
  assert.deepEqual(stageWinners([ko("semi-finals", 1, 2)]), {}, "mới biết một cặp bán kết");
  assert.deepEqual(stageWinners([ko("semi-finals", 1, 2), ko("semi-finals", 3, 4)]), { semi: [1, 2, 3, 4] });
  assert.deepEqual(stageWinners([ko("final", 1, 3, [2, 1])]), { final: [1, 3], title: [1] });
  assert.deepEqual(stageWinners([ko("final", 1, 3, [1, 1])]), { final: [1, 3] });
});
