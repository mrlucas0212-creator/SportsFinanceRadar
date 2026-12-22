import assert from "node:assert/strict";
import { test } from "node:test";
import { BRANCHES, birthSign, branchRelation, lunarNewYear, yearSign } from "./can-chi.ts";
import { lifePath, personalYear } from "./numerology.ts";

const d = (year: number, month: number, day: number) => ({ year, month, day });
const relation = (a: string, b: string) => branchRelation(BRANCHES.indexOf(a as never), BRANCHES.indexOf(b as never));

test("số chủ đạo: hai cách cộng, giữ số cái", () => {
  assert.deepEqual(lifePath(d(1990, 5, 15)), { by_part: 3, all_digits: 3 });
  assert.deepEqual(lifePath(d(1992, 11, 29)), { by_part: 7, all_digits: 7 });
  // 29/9/2000: 11 + 9 + 2 = 22. 10/10/1980: 1 + 1 + 9 = 11, còn cộng mọi chữ số được 20 → 2.
  assert.deepEqual(lifePath(d(2000, 9, 29)), { by_part: 22, all_digits: 22 });
  assert.deepEqual(lifePath(d(1980, 10, 10)), { by_part: 11, all_digits: 2 });
  assert.throws(() => lifePath(d(2001, 2, 29)));
});

test("năm cá nhân luôn từ 1 đến 9", () => {
  assert.equal(personalYear(d(1990, 5, 15), 2027), 4);
  for (let m = 1; m <= 12; m++) for (let day = 1; day <= 28; day++) {
    const n = personalYear(d(1990, m, day), 2027);
    assert.ok(n >= 1 && n <= 9);
  }
});

test("Tết theo giờ Việt Nam, kể cả các năm khác lịch Trung Quốc", () => {
  for (const x of [d(1985, 1, 21), d(2007, 2, 17), d(2024, 2, 10), d(2025, 1, 29), d(2026, 2, 17), d(2027, 2, 6), d(2028, 1, 26), d(2030, 2, 2)]) {
    assert.deepEqual(lunarNewYear(x.year), x);
  }
});

test("sinh trước Tết thuộc năm âm lịch trước", () => {
  const before = birthSign(d(2027, 2, 5));
  const after = birthSign(d(2027, 2, 6));
  assert.deepEqual([before.stem, before.branch, before.nap_am], ["Bính", "Ngọ", "Thiên Hà Thủy"]);
  assert.deepEqual([after.stem, after.branch, after.element], ["Đinh", "Mùi", "Thủy"]);
});

test("can chi và nạp âm", () => {
  for (const [year, name] of [[1984, "Giáp Tý Hải Trung Kim"], [1990, "Canh Ngọ Lộ Bàng Thổ"], [1983, "Quý Hợi Đại Hải Thủy"], [2002, "Nhâm Ngọ Dương Liễu Mộc"]] as const) {
    const s = yearSign(year);
    assert.equal(`${s.stem} ${s.branch} ${s.nap_am}`, name);
  }
});

test("quan hệ địa chi đối xứng và đúng tập quán", () => {
  assert.equal(relation("Mùi", "Sửu"), "xung");
  assert.equal(relation("Mùi", "Ngọ"), "luc_hop");
  assert.equal(relation("Mùi", "Hợi"), "tam_hop");
  assert.equal(relation("Mùi", "Tý"), "hai");
  assert.equal(relation("Tý", "Sửu"), "luc_hop");
  assert.equal(relation("Dần", "Tỵ"), "hai");
  for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) assert.equal(branchRelation(a, b), branchRelation(b, a));
});
