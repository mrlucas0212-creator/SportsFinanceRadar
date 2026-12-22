import assert from "node:assert/strict";
import { test } from "node:test";
import { daySign } from "../fallback/can-chi.ts";
import { personalDay } from "../fallback/numerology.ts";
import { ATHLETES, athleteSlug } from "./athletes.ts";
import { ageOn, dayReadings } from "./day-reading.ts";
import { fanChart } from "./fan-chart.ts";

const d = (year: number, month: number, day: number) => ({ year, month, day });

test("can chi ngày khớp các ngày đã biết", () => {
  assert.deepEqual(daySign(d(2000, 1, 1)), { stem: "Mậu", branch: "Ngọ", branch_index: 6 });
  const tet = daySign(d(2024, 2, 10)); // mùng 1 Tết Giáp Thìn là ngày Giáp Thìn
  assert.equal(`${tet.stem} ${tet.branch}`, "Giáp Thìn");
});

test("bài đọc ngày: chu kỳ 12 ngày, qua tháng và qua năm vẫn liền", () => {
  const days = dayReadings(d(1990, 5, 15), d(2026, 12, 26), 13); // tuổi Ngọ
  assert.deepEqual(days[6]!.date, d(2027, 1, 1));
  assert.equal(days[0]!.relation, days[12]!.relation);
  assert.equal(days.filter((x) => x.relation === "xung").length, 1 + Number(days[0]!.relation === "xung"));
  assert.equal(days.find((x) => x.relation === "same")!.day.branch, "Ngọ");
  for (const x of days) assert.ok(x.personal_day >= 1 && x.personal_day <= 9);
  assert.equal(personalDay(d(1990, 5, 15), d(2027, 1, 1)), 6); // năm cá nhân 4 + 1 + 1
});

test("tuổi tính theo sinh nhật", () => {
  assert.equal(ageOn(d(1987, 6, 24), d(2026, 6, 23)), 38);
  assert.equal(ageOn(d(1987, 6, 24), d(2026, 6, 24)), 39);
});

test("đường dẫn vận động viên: không dấu, không trùng", () => {
  assert.equal(athleteSlug({ name: "Nguyễn Quang Hải" }), "nguyen-quang-hai");
  assert.equal(athleteSlug({ name: "Iga Świątek" }), "iga-swiatek");
  assert.equal(athleteSlug({ name: "Son Heung-min" }), "son-heung-min");
  const slugs = ATHLETES.map(athleteSlug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test("lá số fan so với vận động viên được chọn, kể cả khi không có điểm chung", () => {
  const messi = ATHLETES.find((a) => a.name === "Lionel Messi")!;
  assert.equal(fanChart(d(1990, 5, 15), 2027, ATHLETES, messi.wikidata).focus!.athlete.name, "Lionel Messi");
  assert.equal(fanChart(d(1990, 5, 15), 2027, ATHLETES).focus, null);
  assert.equal(fanChart(d(1990, 5, 15), 2027, ATHLETES, "Q0").focus, null);
});
