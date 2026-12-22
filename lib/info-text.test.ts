import assert from "node:assert/strict";
import { test } from "node:test";
import { LOCALES } from "./i18n.ts";
import { INFO_PAGES, infoAlternates, infoPath, infoText } from "./info-text.ts";

test("mỗi trang thông tin có đủ hai ngôn ngữ, đường dẫn riêng và mục không trùng mã", () => {
  const paths = new Set<string>();
  for (const page of INFO_PAGES) {
    for (const locale of LOCALES) {
      const text = infoText(page, locale);
      assert.ok(infoPath(page, locale).startsWith(`/${locale}/`));
      paths.add(infoPath(page, locale));
      assert.ok(text.title && text.lead && text.description.length <= 160, `${page} ${locale}`);
      assert.equal(new Set(text.sections.map((s) => s.id)).size, text.sections.length);
      assert.equal((infoAlternates(page, locale).languages as Record<string, string>).en, infoPath(page, "en"));
    }
    assert.equal(infoText(page, "vi").sections.length, infoText(page, "en").sections.length, `${page}: hai ngôn ngữ cùng số mục`);
  }
  assert.equal(paths.size, INFO_PAGES.length * LOCALES.length);
});
