import assert from "node:assert/strict";
import { test } from "node:test";
import { fanText } from "./fan-text.ts";
import { LOCALES } from "./i18n.ts";

test("mỗi số chủ đạo và mỗi năm cá nhân đều có lời, đủ cả hai vế", () => {
  for (const locale of LOCALES) {
    const { numbers, years } = fanText(locale);
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33]) assert.ok(numbers[n]?.name && numbers[n].fit && numbers[n].trip, `${locale} ${n}`);
    for (let n = 1; n <= 9; n++) assert.ok(years[n], `${locale} năm ${n}`);
  }
});

test("tiếng Anh dùng tên con giáp Việt Nam", () => {
  assert.equal(fanText("en").signName(3, "Đinh", "Mão"), "Year of the Cat");
  assert.equal(fanText("en").born("2003-05-05"), "Born May 5, 2003");
});
