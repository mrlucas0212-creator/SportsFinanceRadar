import assert from "node:assert/strict";
import { test } from "node:test";
import { afterLine, aroundMatch, trendChange, trendLine, trendSeries, verdict } from "./index-trend.ts";

const raw = (team_id: number, day: string, rating: number, time = "00:00:00") => ({ team_id, as_of: `${day}T${time}+00:00`, rating });
const points = [raw(1, "2026-12-22", 1730, "18:41:03"), raw(1, "2026-11-10", 1700), raw(2, "2026-12-01", 1500), raw(1, "2026-12-22", 1728), raw(1, "2026-12-01", 1715), raw(1, "2026-12-15", 1721)];

test("chuỗi của một đội: xếp theo thời gian, một ngày giữ lần tính cuối, không lẫn đội khác", () => {
  const s = trendSeries(points, 1);
  assert.deepEqual(s.map((p) => p.rating), [1700, 1715, 1721, 1730]);
  assert.equal(trendSeries(points, 3).length, 0);
});

test("mức đổi 28 ngày lấy điểm gần nhất trước mốc; thiếu lịch sử thì null", () => {
  const s = trendSeries(points, 1);
  assert.equal(trendChange(s, 28), 30);
  assert.equal(trendChange(s, 14), 15);
  assert.equal(trendChange(s, 90), null);
  assert.equal(trendLine("vi", "Arsenal", s), "Arsenal: 1.730, tăng 30 điểm trong 28 ngày.");
  assert.equal(trendLine("en", "Arsenal", s, 90), null);
});

test("trước và sau trận: lần tính sau phải cách giờ bóng lăn ít nhất 3 giờ", () => {
  const s = trendSeries(points, 1);
  assert.deepEqual(aroundMatch(s, "2026-12-13T15:00:00Z"), { before: 1715, after: 1721 });
  // Lần tính 18:41 ngày 22/12 chỉ sau giờ bóng lăn 17:00 chưa tới 3 giờ: chưa tính là "sau trận".
  assert.equal(aroundMatch(s, "2026-12-22T17:00:00Z"), null);
  assert.equal(afterLine("vi", "Arsenal", { before: 1715, after: 1721 }), "Arsenal: 1.715 → 1.721 (+6)");
  assert.equal(afterLine("en", "Fulham", { before: 1500.4, after: 1488 }), "Fulham: 1,500 → 1,488 (−12)");
});

test("nhận xét sau trận theo thứ hạng của kết quả trong ba khả năng", () => {
  const p = { p_home: 0.25, p_draw: 0.24, p_away: 0.51 };
  assert.match(verdict("vi", p, "away"), /cao nhất \(51%\)/);
  assert.match(verdict("vi", p, "home"), /thứ hai/);
  assert.match(verdict("en", p, "draw"), /least likely \(24%\)/);
});
