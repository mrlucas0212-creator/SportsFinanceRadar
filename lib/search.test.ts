import assert from "node:assert/strict";
import { test } from "node:test";
import { fold, searchItems, searchPath, type SearchItem } from "./search.ts";

const items: SearchItem[] = [
  { kind: "team", name: "Arsenal FC", alias: "ARS Arsenal", href: "/a" },
  { kind: "team", name: "Aston Villa FC", alias: "AVL Aston Villa", href: "/b" },
  { kind: "league", name: "Bồ Đào Nha – Primeira Liga", href: "/c" },
  { kind: "term", name: "Điểm Brier", href: "/d" },
  { kind: "team", name: "Paris Saint-Germain FC", alias: "PSG Paris SG", href: "/e" },
];

test("bỏ dấu tiếng Việt, kể cả chữ đ", () => {
  assert.equal(fold("  Bồ Đào Nha "), "bo dao nha");
});

test("dưới hai chữ thì chưa tìm", () => {
  assert.deepEqual(searchItems(items, "a"), []);
});

test("khớp đầu tên xếp trước khớp giữa tên; gõ không dấu vẫn ra", () => {
  assert.deepEqual(searchItems(items, "ar").map((i) => i.href), ["/a", "/e"]); // "Paris" chỉ chứa "ar" nên xếp sau
  assert.deepEqual(searchItems(items, "bo dao").map((i) => i.href), ["/c"]);
  assert.deepEqual(searchItems(items, "brier").map((i) => i.href), ["/d"]);
});

test("tìm theo mã ba chữ và theo từ ở giữa tên", () => {
  assert.deepEqual(searchItems(items, "psg").map((i) => i.href), ["/e"]);
  assert.deepEqual(searchItems(items, "villa").map((i) => i.href), ["/b"]);
  assert.deepEqual(searchItems(items, "germain").map((i) => i.href), ["/e"]);
});

test("giới hạn số kết quả và mỗi ngôn ngữ một đường dẫn", () => {
  assert.equal(searchItems(items, "fc", 2).length, 2);
  assert.notEqual(searchPath("vi"), searchPath("en"));
});
