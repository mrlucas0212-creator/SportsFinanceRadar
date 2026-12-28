import assert from "node:assert/strict";
import { test } from "node:test";
import { backwardRanks, expiringClaims, wornSentences } from "./machine-words.ts";

// Đội và con số đều là giả.
const vi = [{ label: "Thứ hạng trong giải: tỉ lệ trận không ghi bàn của Đội A (%)", value: "19" }, { label: "Thứ hạng trong giải: bàn thắng mỗi trận của Đội B", value: "3" }, { label: "Thứ hạng trong giải: bàn thua mỗi trận của Đội B", value: "2" }, { label: "Hạng của Đội A", value: "16" }];
const en = [{ label: "League rank: Team A share of matches without scoring (%)", value: "19" }, { label: "League rank: Team B goals scored per match", value: "3" }];

test("hạng viết ngược chiều bị bắt, viết đúng chiều hoặc đếm từ đầu kia thì qua", () => {
  assert.deepEqual(backwardRanks("Không ghi bàn ở 44% số trận, tỉ lệ cao thứ 19 giải.", vi, "vi"), ["cao thứ 19"]);
  assert.deepEqual(backwardRanks("Tỉ lệ ấy cao thứ nhì giải, chỉ xếp thứ 19.", vi, "vi"), []);
  assert.deepEqual(backwardRanks("Ghi 1,88 bàn, cao thứ 3 giải; để thua ít thứ 2.", vi, "vi"), []);
  assert.deepEqual(backwardRanks("Đội B ghi bàn ít thứ 3 giải.", vi, "vi"), ["ít thứ 3"]);
  assert.deepEqual(backwardRanks("the 19th-highest share; the 2nd-highest share; the 3rd-most goals; the 3rd-fewest goals", en, "en"), ["19th-highest", "3rd-fewest"]);
  // Bảng không có dòng thứ hạng nào mang con số đó: không đủ căn cứ, để bộ kiểm số lo.
  assert.deepEqual(backwardRanks("cao thứ 16 giải", vi, "vi"), []);
});

test("câu nói trang chưa có thứ gì đó", () => {
  assert.deepEqual(expiringClaims("Trang cũng chưa có lợi suất 2 năm của khu vực này.", "vi"), ["Trang cũng chưa có"]);
  assert.deepEqual(expiringClaims("This site does not yet carry that yield.", "en"), ["This site does not yet"]);
  assert.deepEqual(expiringClaims("Hai đội chưa gặp nhau lần nào trong dữ liệu trang đang có. Tình trạng chưa có lời giải.", "vi"), []);
  assert.deepEqual(expiringClaims("There is no previous meeting in this site's data. The Fed has not yet moved.", "en"), []);
});

test("câu mẫu lặp ở ba bài đang đăng; câu nêu số và câu ngắn không tính", () => {
  const line = "Radar AI chưa tính tới chấn thương, thẻ phạt và đội hình ra sân.";
  const old = `Mở bài khác nhau. ${line}\nKhả năng cả hai đội cùng ghi bàn là 57%.`;
  assert.deepEqual(wornSentences(`Đoạn mới. ${line}`, [old, old, old]), [line]);
  assert.deepEqual(wornSentences(`Đoạn mới. ${line}`, [old, old]), []);
  assert.deepEqual(wornSentences("Khả năng cả hai đội cùng ghi bàn là 57%. Đoạn ngắn.", [old, old, old]), []);
});
