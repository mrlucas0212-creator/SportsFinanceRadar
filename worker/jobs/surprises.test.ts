import assert from "node:assert/strict";
import { test } from "node:test";
import { surpriseLine, surpriseP } from "./surprises.ts";

test("số lần xảy ra đúng bằng kỳ vọng thì không có gì bất thường", () => {
  assert.ok(surpriseP({ expected: 12, variance: 10.8, happened: 12 }) > 0.4);
});

test("xảy ra gấp đôi kỳ vọng trên mẫu đủ lớn thì báo rõ", () => {
  const p = surpriseP({ expected: 12, variance: 10.8, happened: 24 });
  assert.ok(p < 0.001, String(p));
  assert.match(surpriseLine({ source: "model", matches: 150, calls: 120, expected: 12, variance: 10.8, happened: 24 }), /NHIỀU HƠN RÕ/);
});

test("kỳ vọng còn nhỏ thì chỉ đếm, không kết luận dù số có lệch", () => {
  const line = surpriseLine({ source: "model", matches: 10, calls: 3, expected: 0.4, variance: 0.35, happened: 2 });
  assert.match(line, /chưa kết luận/);
  assert.doesNotMatch(line, /p =/);
});

test("khớp phân phối nhị thức: 100 lần nói 10%, thấy từ 16 lần trở lên có xác suất khoảng 4%", () => {
  const p = surpriseP({ expected: 10, variance: 9, happened: 16 });
  assert.ok(p > 0.025 && p < 0.05, String(p));
});

test("không có phương sai thì không kết luận", () => {
  assert.equal(surpriseP({ expected: 0, variance: 0, happened: 0 }), 1);
});
