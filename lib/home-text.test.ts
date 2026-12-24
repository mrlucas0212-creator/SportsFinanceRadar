import assert from "node:assert/strict";
import { test } from "node:test";
import { boardFor, dayIn, dayStrip, type BoardGroup } from "./home-text.ts";

const t = { name: "A", code: null, crest: null };
const m = (id: number, iso: string, done = false, confirmed = true) => ({ id, iso, confirmed, done, home: t, away: t, score: null, href: null, p: null });

test("dải ngày: ba ngày trước tới bốn ngày sau, qua ranh giới tháng và năm", () => {
  assert.deepEqual(dayStrip("2026-12-30"), ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
});

test("ngày của trận theo múi giờ người xem: 20:00 UTC là hôm sau ở Việt Nam", () => {
  assert.equal(dayIn("2026-12-26T20:00:00Z", "Asia/Ho_Chi_Minh"), "2026-12-27");
  assert.equal(dayIn("2026-12-26T20:00:00Z", "Europe/London"), "2026-12-26");
});

test("bảng trận một ngày: lọc theo ngày và trạng thái, bỏ giải trống, trận chưa chốt giờ theo ngày của nguồn", () => {
  const groups: BoardGroup[] = [
    { key: "a", name: "A", href: "/a", emblem: "", matches: [m(1, "2026-12-26T20:00:00Z"), m(2, "2026-12-26T10:00:00Z", true), m(3, "2026-12-27T00:00:00Z", false, false)] },
    { key: "b", name: "B", href: "/b", emblem: "", matches: [m(4, "2026-12-29T12:00:00Z")] },
  ];
  const ids = (day: string, f: "all" | "next" | "done") => boardFor(groups, day, "Asia/Ho_Chi_Minh", f).map((g) => [g.key, g.matches.map((x) => x.id)]);
  assert.deepEqual(ids("2026-12-27", "all"), [["a", [1, 3]]]);
  assert.deepEqual(ids("2026-12-26", "all"), [["a", [2]]]);
  assert.deepEqual(ids("2026-12-26", "next"), []);
  assert.deepEqual(ids("2026-12-26", "done"), [["a", [2]]]);
});
