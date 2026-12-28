import assert from "node:assert/strict";
import { test } from "node:test";
import { modelPick, packAnswer, parsePicks, record, setPick, settle, settleAll, threeWay } from "./picks.ts";

const KICK = Date.UTC(2026, 11, 26, 15);

test("chọn trước giờ bóng lăn thì ghi và đổi được; sau đó thì không", () => {
  let p = setPick({}, 7, "home", KICK - 3_600_000, KICK);
  p = setPick(p, 7, "draw", KICK - 60_000, KICK);
  assert.equal(p[7]!.pick, "draw");
  assert.equal(setPick(p, 7, "away", KICK, KICK), p);
  assert.deepEqual(setPick({}, 8, "home", KICK + 1, KICK), {});
});

test("chốt kết quả một lần; thành tích đếm riêng các trận có Radar AI", () => {
  let p = setPick(setPick(setPick({}, 1, "home", 1, KICK), 2, "draw", 2, KICK), 3, "away", 3, KICK);
  p = settle(p, 1, "home", "home");
  p = settle(p, 2, "away", null);
  p = settle(p, 1, "away", "away"); // đã chốt thì giữ nguyên
  assert.equal(settle(p, 99, "home", "home"), p);
  assert.deepEqual(record(p), { settled: 2, right: 1, with_model: 1, model_right: 1, mine_with_model: 1 });
});

test("đọc lại: bỏ dòng sai dạng, chuỗi hỏng thì rỗng; giữ tối đa 400 trận", () => {
  assert.deepEqual(parsePicks("{hỏng"), {});
  assert.deepEqual(parsePicks(JSON.stringify([1])), {});
  assert.deepEqual(parsePicks(JSON.stringify({ 1: { pick: "home", at: "2026-12-26T00:00:00.000Z", outcome: "draw", model: "x" }, abc: { pick: "home", at: "a" }, 2: { pick: "win", at: "a" } })),
    { 1: { pick: "home", at: "2026-12-26T00:00:00.000Z", outcome: "draw", model: null } });
  let p = {};
  for (let i = 1; i <= 405; i++) p = setPick(p, i, "home", i * 1000, KICK);
  assert.deepEqual([Object.keys(p).length, "1" in p, "405" in p], [400, false, true]);
});

test("lựa chọn của Radar AI: xác suất cao nhất; hoà nhau thì không có", () => {
  assert.equal(modelPick({ p_home: 0.5, p_draw: 0.3, p_away: 0.2 }), "home");
  assert.equal(modelPick({ p_home: 0.4, p_draw: 0.2, p_away: 0.4 }), null);
  assert.equal(modelPick(null), null);
});

test("chốt nhiều trận một lần từ bảng kết quả trong trang; so ba bên chỉ trên trận cả ba cùng có lựa chọn", () => {
  const p = [1, 2, 3, 4, 5].reduce((all, id) => setPick(all, id, "home", id, KICK), {});
  const answers = { 1: packAnswer("home", "home", "away"), 2: packAnswer("draw", "home", "draw"), 3: packAnswer("home", null, "home"), 4: "x??", 9: packAnswer("away", "away", "away") };
  assert.equal(answers[3], "h-h");
  const done = settleAll(p, answers);
  assert.deepEqual(record(done), { settled: 3, right: 2, with_model: 2, model_right: 1, mine_with_model: 1 });
  assert.equal(settleAll(done, answers), done, "không có gì mới thì không ghi lại");
  assert.deepEqual(threeWay(done, answers), { n: 2, mine: 1, model: 1, mystic: 1 });
  assert.deepEqual(threeWay({}, answers), { n: 0, mine: 0, model: 0, mystic: 0 });
});
