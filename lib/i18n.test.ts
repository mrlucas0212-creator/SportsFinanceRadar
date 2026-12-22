import assert from "node:assert/strict";
import { test } from "node:test";
import { isLocale, localizedAlternates } from "./i18n.ts";

test("chỉ nhận ngôn ngữ được hỗ trợ", () => {
  assert.equal(isLocale("vi"), true);
  assert.equal(isLocale("en"), true);
  assert.equal(isLocale("fr"), false);
  assert.equal(isLocale("toString"), false);
});

test("hreflang trỏ đủ hai chiều và có x-default", () => {
  assert.deepEqual(localizedAlternates("en", "/x"), {
    canonical: "/en/x",
    languages: { vi: "/vi/x", en: "/en/x", "x-default": "/vi/x" },
  });
});
