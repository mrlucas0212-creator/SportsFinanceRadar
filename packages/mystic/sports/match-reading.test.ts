import assert from "node:assert/strict";
import { test } from "node:test";
import { birthSign, branchRelation, daySign } from "../fallback/can-chi.ts";
import { localDate, matchReading, type SquadMember } from "./match-reading.ts";

// Cầu thủ giả. Ngày sinh giữa năm để không vướng Tết.
const date = { year: 2026, month: 12, day: 26 };
const day = daySign(date).branch_index;
const born = (year: number) => ({ year, month: 7, day: 1 });
const years = (kind: (r: string) => boolean) => [1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000, 2001].filter((y) => kind(branchRelation(birthSign(born(y)).branch_index, day)));
const squad = (ys: number[]): SquadMember[] => ys.map((y, i) => ({ slug: `p${y}-${i}`, name: `Người ${y}`, born: born(y) }));
const base = { home: 0.45, draw: 0.25, away: 0.3 };

test("hai đội bằng điểm thì giữ nguyên mốc; đội nhiều người hợp ngày được nghiêng về", () => {
  const good = years((r) => r === "tam_hop" || r === "luc_hop");
  const bad = years((r) => r === "xung" || r === "hai");
  assert.ok(good.length >= 2 && bad.length >= 1);
  const even = matchReading(date, squad(good), squad(good), base);
  assert.deepEqual([even.lean, even.p_home, even.p_draw, even.p_away], [0, 0.45, 0.25, 0.3]);
  const tilted = matchReading(date, squad(good), squad(bad), base);
  assert.equal(tilted.lean, 2);
  assert.ok(tilted.p_home > 0.45 && tilted.p_away < 0.3);
  assert.ok(Math.abs(tilted.p_home + tilted.p_draw + tilted.p_away - 1) < 1e-12);
  const mirrored = matchReading(date, squad(bad), squad(good), base);
  assert.ok(mirrored.p_away > 0.3 && mirrored.home.clash.length === bad.length);
});

test("người chưa đủ 18 tuổi không được tính", () => {
  const good = years((r) => r === "tam_hop" || r === "luc_hop")[0]!;
  const minor = { slug: "tre", name: "Trẻ", born: { year: 2009, month: 1, day: 1 } };
  const r = matchReading(date, [...squad([good]), minor], [], base);
  assert.equal(r.home.counted, 1);
  assert.ok(!JSON.stringify(r).includes("tre"));
  assert.equal(r.away.score, 0);
});

test("ngày tính theo nơi đá: 02:00 giờ Việt Nam vẫn là hôm trước ở Anh", () => {
  assert.deepEqual(localDate("2026-12-27T19:00:00Z", "Europe/London"), { year: 2026, month: 12, day: 27 });
  assert.deepEqual(localDate("2026-12-27T19:00:00Z", "Asia/Ho_Chi_Minh"), { year: 2026, month: 12, day: 28 });
});
