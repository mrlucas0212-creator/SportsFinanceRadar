import assert from "node:assert/strict";
import { test } from "node:test";
import { birthSign } from "../fallback/can-chi.ts";
import { ATHLETES, type Athlete } from "./athletes.ts";
import { chartYear, fanChart } from "./fan-chart.ts";

const person = (name: string, born: string): Athlete => ({ name, born, sport: "football", wikidata: "Q0" });
const birth = { year: 1990, month: 5, day: 15 }; // Canh Ngọ, số chủ đạo 3

test("xếp người có nhiều điểm chung trước, tách người khác nhịp", () => {
  const chart = fanChart(birth, 2027, [
    person("xung", "1996-06-01"), // Bính Tý
    person("tam hợp", "1994-06-02"), // Giáp Tuất, số khác
    person("tam hợp và cùng số", "1994-03-04"), // 3 + 4 + 5 = 12 → 3
    person("không liên quan", "1992-07-07"),
  ]);
  assert.equal(chart.number, 3);
  assert.equal(chart.personal_year, 4);
  assert.deepEqual(chart.in_step.map((m) => m.athlete.name), ["tam hợp và cùng số", "tam hợp"]);
  assert.equal(chart.in_step[0]!.same_number, 3);
  assert.equal(chart.off_beat!.athlete.name, "xung");
});

test("cùng số nhưng xung tuổi thì không nằm ở cả hai bên", () => {
  const chart = fanChart(birth, 2027, [person("lẫn", "1996-02-28")]); // Bính Tý: 1 + 2 + 7 = 10 → 1
  assert.equal(chart.in_step.length, 0);
  const both = fanChart(birth, 2027, [person("lẫn", "1996-03-02")]); // 7 + 3 + 2 = 12 → 3
  assert.equal(both.in_step.length, 0);
  assert.equal(both.off_beat, null);
});

test("danh sách vận động viên: ngày hợp lệ, không trùng, mọi con giáp đều có người cùng nhịp", () => {
  assert.equal(new Set(ATHLETES.map((a) => a.wikidata)).size, ATHLETES.length);
  for (const a of ATHLETES) assert.match(a.wikidata, /^Q\d+$/);
  for (let year = 1984; year < 1996; year++) {
    const chart = fanChart({ year, month: 6, day: 15 }, 2027, ATHLETES);
    assert.ok(chart.in_step.length > 0, birthSign({ year, month: 6, day: 15 }).branch);
  }
});

test("năm của lá số chuyển sang năm sau từ tháng 11", () => {
  assert.equal(chartYear(new Date(2026, 9, 31)), 2026);
  assert.equal(chartYear(new Date(2026, 10, 1)), 2027);
});
