import assert from "node:assert/strict";
import { test } from "node:test";
import { settleFast } from "./settle-fast.ts";

const none = { settled: [], matched: [], differed: [], held: [] };
test("chốt tạm: khớp thì chỉ ghi nhật ký, lệch hay chưa đủ chắc thì cảnh báo", async () => {
  const lines: string[] = [], log = (l: string) => void lines.push(l);
  assert.deepEqual(await settleFast({ settle: async () => ({ ...none, settled: [7], matched: [5, 6] }), log }), { warnings: [] });
  assert.equal(lines.length, 2);
  const { warnings } = await settleFast({ settle: async () => ({ ...none, differed: [{ id: 5, fast: "2-1", official: "2-2" }], held: [9] }), log });
  assert.match(warnings[0]!, /trận 5 chốt tạm 2-1, nguồn chính ghi 2-2/);
  assert.match(warnings[1]!, /1 trận \(9\)/);
  assert.equal(lines.length, 2);
});

test("chốt tạm: chưa có migration hay cơ sở dữ liệu lỗi thì lượt nạp vẫn chạy tiếp", async () => {
  assert.deepEqual(await settleFast({ settle: async () => null }), { warnings: [] });
  assert.deepEqual(await settleFast({ settle: async () => { throw new Error("mất mạng"); } }), { warnings: ["settle-fast: mất mạng"] });
});
