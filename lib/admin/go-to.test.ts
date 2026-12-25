import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fieldOfCheck, fieldOfPlace } from "./go-to.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const spots = new Set([...read("../../components/admin/Editor.tsx").matchAll(/(?:data-o|spot)="([^"]+)"/g)].map((m) => m[1]));

test("mọi mục chấm đều dẫn tới một ô có thật trong biểu mẫu", () => {
  const ids = [...read("./score.ts").matchAll(/add\("(?:seo|aeo|trust)", "([^"]+)"/g)].map((m) => m[1]!);
  assert.ok(ids.length > 25);
  assert.deepEqual(ids.filter((id) => !spots.has(fieldOfCheck(id) ?? "")), []);
});

test("mọi lỗi chặn của bộ kiểm đều dẫn tới một ô có thật", () => {
  const places = [...read("./article.ts").matchAll(/^ {2}need\(.*?, "([^"]+)", ["`]/gm)].map((m) => m[1]!);
  assert.ok(places.length > 8);
  assert.deepEqual([...places, "Phần 2, đoạn 1", "Toàn bài", "Dữ kiện 3"].filter((w) => !spots.has(fieldOfPlace(w) ?? "")), []);
});
