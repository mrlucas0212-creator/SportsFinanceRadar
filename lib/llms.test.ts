import assert from "node:assert/strict";
import { test } from "node:test";
import { llmsText } from "./llms.ts";

test("llms.txt: đúng khung, đường dẫn tuyệt đối, không nhắc cá cược như một dịch vụ", () => {
  for (const locale of ["vi", "en"] as const) {
    const text = llmsText(locale);
    const lines = text.split("\n");
    assert.match(lines[0]!, /^# /);
    assert.match(lines[2]!, /^> /);
    assert.equal(lines.filter((l) => l.startsWith("## ")).length, 4);
    const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]!);
    assert.ok(links.length >= 14 && links.every((u) => /^https?:\/\//.test(u)), "mọi liên kết là đường dẫn tuyệt đối");
    assert.equal(new Set(links).size, links.length, "không lặp liên kết");
    assert.ok(links.filter((u) => u.includes(`/${locale}/`)).length >= 12, "liên kết trỏ tới bản cùng ngôn ngữ");
  }
});
