import assert from "node:assert/strict";
import { test } from "node:test";
import { findTerm, glossaryAlternates, glossaryPath, TERMS, termById } from "./glossary.ts";

test("thuật ngữ: mã và đường dẫn không trùng, liên kết chéo trỏ tới thuật ngữ có thật, đủ hai ngôn ngữ", () => {
  assert.equal(new Set(TERMS.map((t) => t.id)).size, TERMS.length);
  for (const locale of ["vi", "en"] as const) {
    assert.equal(new Set(TERMS.map((t) => t[locale].slug)).size, TERMS.length);
    for (const t of TERMS) {
      assert.match(t[locale].slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      assert.ok(t[locale].short.length >= 30 && t[locale].short.length <= 160, `${t.id} ${locale}: câu tóm tắt dùng làm thẻ mô tả`);
      assert.ok(t[locale].body.length >= 2);
      assert.equal(findTerm(locale, t[locale].slug), t);
    }
  }
  for (const t of TERMS) {
    for (const id of t.related) assert.ok(termById(id) && id !== t.id, `${t.id} → ${id}`);
    assert.equal(Boolean(t.vi.example), Boolean(t.en.example), `${t.id}: ví dụ phải có ở cả hai ngôn ngữ hoặc không`);
    if (t.see) assert.ok(t.see.vi.startsWith("/vi/") && t.see.en.startsWith("/en/"));
  }
  const brier = termById("brier")!;
  assert.equal(glossaryPath("vi", brier), "/vi/thuat-ngu/diem-brier");
  assert.deepEqual(glossaryAlternates("en", brier), { canonical: "/en/glossary/brier-score", languages: { vi: "/vi/thuat-ngu/diem-brier", en: "/en/glossary/brier-score", "x-default": "/vi/thuat-ngu/diem-brier" } });
});

test("ví dụ điểm Brier trong bài khớp với phép tính", () => {
  const b = (p: number[], hit: number) => p.reduce((s, x, k) => s + (x - (k === hit ? 1 : 0)) ** 2, 0);
  assert.equal(Math.round(b([0.6, 0.25, 0.15], 0) * 1000) / 1000, 0.245);
  assert.equal(Math.round(b([0.6, 0.25, 0.15], 2) * 1000) / 1000, 1.145);
});
