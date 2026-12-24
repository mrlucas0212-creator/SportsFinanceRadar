import assert from "node:assert/strict";
import { test } from "node:test";
import { remember } from "./remember.ts";

test("nhớ trong hạn, hết hạn thì đọc lại, lỗi không được nhớ", async () => {
  let t = 0, calls = 0, broken = false;
  const get = remember(100, async (key) => { calls++; if (broken) throw new Error("hỏng"); return `${key}${calls}`; }, () => t);
  assert.equal(await get("a"), "a1");
  assert.equal(await get("a"), "a1");
  assert.equal(await get("b"), "b2");
  t = 100; broken = true;
  await assert.rejects(get("a"));
  broken = false;
  assert.equal(await get("a"), "a4");
});
