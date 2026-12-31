import assert from "node:assert/strict";
import { test } from "node:test";
import { boardFor, countdown, dayIn, dayStrip, opensPeek, pickSpot, trimBoard, verdict, type BoardFilter, type BoardGroup, type BoardState, type SpotMatch } from "./home-text.ts";

const t = { name: "A", slug: null, code: null, crest: null };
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

test("bộ lọc theo trạng thái mới hơn bản dựng sẵn", () => {
  const groups: BoardGroup[] = [{ key: "a", name: "A", href: "/a", emblem: "", matches: [1, 2, 3, 4].map((id) => m(id, "2026-12-26T12:30:00Z", id === 4)) }];
  const ids = (f: BoardFilter) => boardFor(groups, "2026-12-26", "UTC", f, new Map<number, BoardState>([[1, "live"], [2, "done"], [4, "live"]])).flatMap((g) => g.matches.map((x) => x.id));
  assert.deepEqual([ids("all"), ids("live"), ids("next"), ids("done")], [[1, 2, 3, 4], [1], [3], [2, 4]]);
});

test("rút gọn ngày đông trận: giữ thứ tự giải, dư một hai trận thì hiện hết", () => {
  const g = (key: string, n: number): BoardGroup => ({ key, name: key, href: "", emblem: "", matches: Array.from({ length: n }, (_, i) => m(i, "2026-12-26T10:00:00Z")) });
  const cut = trimBoard([g("a", 5), g("b", 12), g("c", 3)], 10);
  assert.deepEqual([cut.shown.map((x) => [x.key, x.matches.length]), cut.rest], [[["a", 5], ["b", 5]], 10]);
  assert.equal(trimBoard([g("a", 12)], 10).rest, 0);
});

const spot = (id: number, iso: string, p: [number, number, number] | null, more: Partial<SpotMatch> = {}): SpotMatch => ({ ...m(id, iso), p, league: "L", article: null, ...more });
const now = Date.parse("2026-12-26T08:00:00Z");

test("trận tâm điểm: cân sức nhất trong 24 giờ, bài nhận định được ưu tiên, trận đã qua hai giờ bị bỏ", () => {
  const list = [
    spot(1, "2026-12-26T05:00:00Z", [0.34, 0.33, 0.33]), // đã xong từ lâu mà nguồn chưa có kết quả
    spot(2, "2026-12-26T12:00:00Z", [0.7, 0.2, 0.1]),
    spot(3, "2026-12-26T15:00:00Z", [0.4, 0.25, 0.35]),
    spot(4, "2026-12-28T15:00:00Z", [0.34, 0.33, 0.33]), // ngoài 24 giờ
  ];
  assert.deepEqual([pickSpot(list, now, null)?.match.id, pickSpot(list, now, null)?.why], [3, "closest"]);
  const written = list.map((x) => (x.id === 2 ? { ...x, article: "/bai" } : x));
  assert.deepEqual([pickSpot(written, now, null)?.match.id, pickSpot(written, now, null)?.why], [2, "article"]);
  assert.equal(pickSpot([list[0]!], now, null), null);
  assert.equal(pickSpot([spot(5, "2026-12-26T12:00:00Z", null)], now, null), null);
});

test("trận tâm điểm: đội người đọc đã chọn đứng trước mọi tiêu chí", () => {
  const list = [spot(1, "2026-12-26T12:00:00Z", [0.4, 0.3, 0.3]), spot(2, "2026-12-27T12:00:00Z", [0.8, 0.1, 0.1], { away: { ...t, slug: "arsenal" } })];
  assert.deepEqual([pickSpot(list, now, "arsenal")?.match.id, pickSpot(list, now, "arsenal")?.why], [2, "mine"]);
  assert.equal(pickSpot(list, now, "chelsea")?.match.id, 1);
});

test("đếm ngược: ngày kèm giờ, giờ kèm phút, tới giờ thì thôi", () => {
  assert.equal(countdown(27 * 3_600_000, "vi"), "Còn 1 ngày 3 giờ");
  assert.equal(countdown(3 * 3_600_000 + 12 * 60_000, "vi"), "Còn 3 giờ 12 phút");
  assert.equal(countdown(61 * 60_000, "en"), "In 1 hour 1 minute");
  assert.equal(countdown(48 * 3_600_000, "en"), "In 2 days");
  assert.equal(countdown(0, "vi"), null);
});

test("đối chiếu dự đoán với kết quả: đúng khi khả năng cao nhất đã xảy ra, bằng nhau cũng tính", () => {
  assert.deepEqual(verdict([0.51, 0.24, 0.25], [2, 0]), { outcome: 0, hit: true });
  assert.deepEqual(verdict([0.51, 0.24, 0.25], [1, 1]), { outcome: 1, hit: false });
  assert.deepEqual(verdict([0.4, 0.2, 0.4], [0, 1]), { outcome: 2, hit: true });
});

test("xem nhanh: chỉ cú bấm chuột trái thường; bàn phím và mở thẻ mới vẫn tới trang trận", () => {
  const click = { button: 0, detail: 1, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  assert.equal(opensPeek(click), true);
  for (const other of [{ detail: 0 }, { button: 1 }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) assert.equal(opensPeek({ ...click, ...other }), false);
});
