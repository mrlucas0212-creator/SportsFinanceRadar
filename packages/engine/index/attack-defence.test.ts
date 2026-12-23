import assert from "node:assert/strict";
import { test } from "node:test";
import { attackDefence, type GoalsMatch } from "./attack-defence.ts";
import { createRng } from "../core/rng.ts";

const m = (h: number, a: number, hs: number, as: number): GoalsMatch => ({ home_team_id: h, away_team_id: a, home_score: hs, away_score: as });

test("không có trận hoặc không có bàn thì không tính", () => {
  assert.equal(attackDefence([1, 2], []), null);
  assert.equal(attackDefence([1, 2], [m(1, 2, 0, 0)]), null);
});

test("hệ số có trung bình nhân bằng 1; đội ghi nhiều có công cao, đội thủng nhiều có thủ kém", () => {
  const s = attackDefence([1, 2, 3], [m(1, 2, 4, 0), m(2, 3, 1, 1), m(3, 1, 0, 3), m(2, 1, 0, 2), m(3, 2, 1, 2), m(1, 3, 5, 1)], 1)!;
  const of = new Map(s.teams.map((t) => [t.team_id, t]));
  for (const key of ["attack", "concede"] as const) assert.ok(Math.abs(s.teams.reduce((x, t) => x * t[key], 1) - 1) < 1e-9);
  assert.ok(of.get(1)!.attack > of.get(2)!.attack && of.get(1)!.concede < of.get(3)!.concede);
  assert.deepEqual([s.matches, of.get(1)!.played], [6, 4]);
});

test("chỉnh theo đối thủ: cùng số bàn nhưng gặp hàng thủ mạnh hơn thì sức công cao hơn", () => {
  // Đội 3 thủ rất chắc, đội 4 thủ rất kém. Đội 1 ghi 2 bàn vào đội 3; đội 2 ghi 2 bàn vào đội 4.
  const base = [m(3, 4, 3, 0), m(4, 3, 0, 3), m(3, 4, 4, 0), m(4, 3, 0, 2), m(1, 2, 1, 1), m(2, 1, 1, 1)];
  const s = attackDefence([1, 2, 3, 4], [...base, m(1, 3, 2, 0), m(2, 4, 2, 0)], 2)!;
  const of = new Map(s.teams.map((t) => [t.team_id, t]));
  assert.ok(of.get(3)!.concede < of.get(4)!.concede);
  assert.ok(of.get(1)!.attack > of.get(2)!.attack, `${of.get(1)!.attack} so với ${of.get(2)!.attack}`);
});

test("kéo về trung bình: bàn giả càng nhiều, hệ số càng gần 1", () => {
  const ms = [m(1, 2, 5, 0), m(2, 1, 0, 4)];
  const spread = (prior: number) => attackDefence([1, 2], ms, prior)!.teams[0]!.attack;
  assert.ok(spread(0.5) > spread(20) && spread(20) > 1);
});

test("tìm lại được hệ số đã dùng để sinh dữ liệu", () => {
  const rand = createRng(7);
  const truth = new Map([[1, [1.5, 0.7]], [2, [1.1, 0.9]], [3, [0.9, 1.1]], [4, [0.67, 1.44]]]);
  const poisson = (mu: number) => { let k = 0, p = Math.exp(-mu), s = p; const u = rand(); while (u > s) { k++; p *= mu / k; s += p; } return k; };
  const ms: GoalsMatch[] = [];
  for (let rep = 0; rep < 150; rep++) for (const h of truth.keys()) for (const a of truth.keys()) if (h !== a)
    ms.push(m(h, a, poisson(1.5 * truth.get(h)![0]! * truth.get(a)![1]!), poisson(1.2 * truth.get(a)![0]! * truth.get(h)![1]!)));
  const s = attackDefence([...truth.keys()], ms, 1)!;
  for (const t of s.teams) {
    assert.ok(Math.abs(t.attack - truth.get(t.team_id)![0]!) < 0.08, `công đội ${t.team_id}: ${t.attack}`);
    assert.ok(Math.abs(t.concede - truth.get(t.team_id)![1]!) < 0.08, `thủ đội ${t.team_id}: ${t.concede}`);
  }
});
