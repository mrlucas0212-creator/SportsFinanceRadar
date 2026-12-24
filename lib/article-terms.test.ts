import assert from "node:assert/strict";
import { test } from "node:test";
import { termsIn } from "./article-terms.ts";

test("thuật ngữ trong bài: khớp nguyên từ, theo thứ tự gặp trước, không có thì rỗng", () => {
  const found = termsIn("vi", ["Radar Index đo sức mạnh.", "Xác suất 51%."]);
  assert.deepEqual(found.map((t) => t.id), ["radar-index", "probability"]);
  assert.deepEqual(termsIn("vi", ["Không có gì đáng giải thích."]), []);
  assert.equal(termsIn("en", ["The probability of a draw."])[0]!.id, "probability");
  assert.equal(termsIn("vi", ["Radar Index, xác suất."], 1).length, 1);
});
