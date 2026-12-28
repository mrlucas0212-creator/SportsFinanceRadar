import assert from "node:assert/strict";
import { test } from "node:test";
import { explainMoves, type Chances } from "./explain-moves.ts";
import type { DbMatch } from "./predict-matches.ts";

// Đội và con số đều là giả.
const now = new Date("2030-01-20T12:00:00Z");
const game = (id: number, home: number, away: number, kickoff_at: string): DbMatch => ({ id, home_team_id: home, away_team_id: away, kickoff_at, status: "finished", home_score: 1, away_score: 0, kickoff_confirmed: true }) as DbMatch;
const OLD = game(1, 1, 2, "2030-01-05T15:00:00Z"), OWN = game(2, 1, 3, "2030-01-18T15:00:00Z"), RIVAL = game(3, 2, 4, "2030-01-18T18:00:00Z");
/** Trận của đội 1 thêm 0,10; trận của đối thủ thêm 0,04; cả hai cùng có thì thêm 0,02 nữa. Đội 9 đứng yên. */
const chances = (ms: DbMatch[]): Chances => {
  const has = (id: number) => ms.some((m) => m.id === id && m.status === "finished");
  return new Map([["title", new Map([[1, 0.3 + (has(2) ? 0.1 : 0) + (has(3) ? 0.04 : 0) + (has(2) && has(3) ? 0.02 : 0)], [9, 0.2]])]]);
};
async function explain(matches: DbMatch[], earlier = ["2030-01-13T06:00:00Z"]) {
  let runs = 0;
  const out = await explainMoves({ matches, earlier: earlier.map((as_of) => ({ as_of })), now, iterations: 10_000, chances: chances(matches), recompute: async (ms) => (runs++, chances(ms)) });
  return { out, runs };
}

test("chia thay đổi thành phần của đội và phần của đội khác, phần chung chia đôi, cộng lại đủ", async () => {
  const { out, runs } = await explain([OLD, OWN, RIVAL]);
  assert.deepEqual(out.get("title")!.get(1), { since: "2030-01-13T06:00:00Z", own: 0.11, others: 0.05 });
  assert.equal(out.get("title")!.has(9), false, "đội không đổi thì không giải thích");
  assert.equal(runs, 3);
});

test("đội không đá thì phần của đội bằng đúng 0", async () => {
  const { out } = await explain([OLD, RIVAL]);
  assert.deepEqual(out.get("title")!.get(1), { since: "2030-01-13T06:00:00Z", own: 0, others: 0.04 });
});

test("trận còn đang đá ở mốc cũ được tính là kết quả mới", async () => {
  const { out } = await explain([OLD, { ...OWN, kickoff_at: "2030-01-13T05:00:00Z" }]);
  assert.equal(out.get("title")!.get(1)!.own, 0.1);
});

test("không có mốc để so, không có trận mới, hoặc mốc trước trận đầu mùa thì không tính", async () => {
  for (const r of [await explain([OLD, OWN], []), await explain([OLD, OWN], ["2030-01-19T00:00:00Z"]), await explain([OLD]), await explain([OWN, RIVAL])]) assert.deepEqual([r.out.size, r.runs], [0, 0]);
});
