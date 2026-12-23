import assert from "node:assert/strict";
import { test } from "node:test";
import { conferenceByLeagueCup, europeBand, europeNote, parseEuropePlaces } from "./europe-places.ts";

test("suất cúp châu Âu: đọc từ điều lệ, bỏ giá trị hỏng; chưa khai báo thì không có dải, không có ghi chú", () => {
  assert.deepEqual(parseEuropePlaces({ europe: { europa_rank: 5, conference_rank: 6 } }), [{ key: "europa", rank: 5 }, { key: "conference", rank: 6 }]);
  assert.deepEqual(parseEuropePlaces({ europe: { europa_rank: 5 } }), [{ key: "europa", rank: 5 }]);
  assert.deepEqual([parseEuropePlaces(null), parseEuropePlaces({}), parseEuropePlaces({ europe: { europa_rank: "5", conference_rank: 0 } })], [[], [], []]);
  assert.deepEqual([europeBand([]), europeNote("vi", [])], [null, null]);
});

test("dải liền hạng 5–6; hai hạng không liền thì không vẽ dải; ghi chú nêu điều kiện cúp quốc gia ở cả hai ngôn ngữ", () => {
  const both = parseEuropePlaces({ europe: { europa_rank: 5, conference_rank: 6 } });
  assert.deepEqual(europeBand(both), { from: 5, to: 6 });
  assert.deepEqual(europeBand([{ key: "europa", rank: 5 }]), { from: 5, to: 5 });
  assert.equal(europeBand([{ key: "europa", rank: 5 }, { key: "conference", rank: 7 }]), null);
  assert.equal(conferenceByLeagueCup({ europe: { europa_rank: 5, conference_via: "league_cup" } }), true);
  assert.match(europeNote("vi", [{ key: "europa", rank: 5 }], true)!, /đội vô địch Cúp Liên đoàn\.$/);
  assert.match(europeNote("vi", both)!, /hạng 5 dự Europa League, hạng 6 dự Conference League\. Một suất Europa League nữa dành cho đội vô địch cúp quốc gia/);
  assert.match(europeNote("en", both)!, /5th place enters the Europa League; 6th place enters the Conference League\. One more Europa League place goes to the domestic cup winner/);
});
