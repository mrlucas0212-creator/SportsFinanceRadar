import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, byTime, clashOf, comingUp, countOn, flashOf, inMonthFile, lateNight, mergeBoards, minuteNow, monthGrid, monthPath, monthsOf, nextBusy, packMonth, playingNow, readMonth, seasonDays, shiftMonth } from "./board.ts";
import { worthWatching, type BoardGroup, type BoardMatch, type BoardState } from "./home-text.ts";

const VN = "Asia/Ho_Chi_Minh";
const t = (name: string) => ({ name, slug: null, code: null, crest: null });
const m = (id: number, iso: string, more: Partial<BoardMatch> = {}): BoardMatch => ({ id, iso, confirmed: true, done: false, home: t(`H${id}`), away: t("K"), score: null, href: null, p: null, ...more });
const g = (key: string, matches: BoardMatch[]): BoardGroup => ({ key, name: key.toUpperCase(), href: `/${key}`, emblem: "", matches });
const ids = (groups: BoardGroup[]) => groups.map((x) => [x.key, x.matches.map((y) => y.id)]);
const none = new Map<number, BoardState>();

test("tháng: qua năm, tuần bắt đầu thứ Hai, tệp tháng nới một ngày mỗi đầu", () => {
  assert.deepEqual([shiftMonth("2026-12", 1), shiftMonth("2027-01", -1), shiftMonth("2027-01", -5)], ["2027-01", "2026-12", "2026-08"]);
  const jan = monthGrid("2027-01"); // 1/1/2027 là thứ Sáu
  assert.deepEqual([jan.slice(0, 5), jan.length, jan.at(-1)], [[null, null, null, null, "2027-01-01"], 35, "2027-01-31"]);
  assert.equal(monthGrid("2028-02").filter(Boolean).length, 29);
  assert.deepEqual(["2026-12-30T20:00:00Z", "2026-12-31T20:00:00Z", "2027-02-01T20:00:00Z", "2027-02-02T00:00:00Z"].map((x) => inMonthFile(x, "2027-01")), [false, true, true, false]);
  assert.equal(monthPath("vi", "2027-01"), "/lich-thang/vi-2027-01.json");
});

test("số trận từng ngày của mùa: ngày kề có trận bỏ qua ngày trống, ngoài mùa thì nhảy về rìa mùa", () => {
  const s = seasonDays(["2027-01-05", "2026-12-30", "2027-01-05", "2027-02-01"])!;
  assert.deepEqual([countOn(s, "2027-01-05"), countOn(s, "2027-01-06"), countOn(s, "2026-01-01"), countOn(null, "2027-01-05")], [2, 0, 0, 0]);
  assert.deepEqual(monthsOf(s), ["2026-12", "2027-01", "2027-02"]);
  assert.deepEqual([nextBusy(s, "2027-01-01", 1), nextBusy(s, "2027-01-01", -1), nextBusy(s, "2027-02-01", 1), nextBusy(s, "2026-12-30", -1)], ["2027-01-05", "2026-12-30", null, null]);
  assert.deepEqual([nextBusy(s, "2026-07-01", 1), nextBusy(s, "2027-07-01", -1)], ["2026-12-30", "2027-02-01"]);
  assert.deepEqual([seasonDays([]), monthsOf(null), nextBusy(null, "2027-01-01", 1)], [null, [], null]);
});

test("tệp tháng: gói rồi mở ra đúng như cũ, đội chỉ viết một lần, tệp hỏng thì null", () => {
  const groups = [g("a", [m(1, "2027-01-05T12:00:00Z"), m(2, "2027-01-06T12:00:00Z", { score: [1, 0], done: true })])], file = packMonth([...groups, g("trong", [])]);
  assert.equal(file.teams.length, 3, "đội K đá hai trận, viết một lần");
  assert.deepEqual(readMonth(JSON.parse(JSON.stringify(file))), groups);
  for (const bad of [null, "<html>", {}, { teams: [], groups: file.groups }, { teams: file.teams, groups: [null] }]) assert.equal(readMonth(bad), null);
});

test("ghép lịch: trận trùng lấy bản đứng trước, giữ thứ tự giải, trận xếp theo giờ", () => {
  const near = [g("a", [m(2, "2027-01-02T12:00:00Z", { article: "/bai" })]), g("b", [])], far = [g("b", [m(3, "2027-01-01T12:00:00Z")]), g("a", [m(1, "2027-01-01T12:00:00Z"), m(2, "2027-01-02T12:00:00Z")])];
  const got = mergeBoards([near, far]);
  assert.deepEqual(ids(got), [["a", [1, 2]], ["b", [3]]]);
  assert.equal(got[0]!.matches[1]!.article, "/bai");
});

test("rạng sáng: trận 3 giờ sáng hôm sau đi cùng lịch tối nay, trận 6 giờ trở đi thì không", () => {
  const groups = [g("a", [m(1, "2027-01-01T20:00:00Z"), m(2, "2027-01-01T17:00:00Z"), m(3, "2027-01-01T23:00:00Z"), m(4, "2027-01-01T15:00:00Z"), m(5, "2027-01-02T00:00:00Z", { confirmed: false })])];
  assert.deepEqual(ids(lateNight(groups, "2027-01-01", VN, "all", none)), [["a", [1, 2]]]);
  assert.deepEqual(ids(lateNight(groups, "2027-01-01", VN, "done", new Map([[2, "done"]]))), [["a", [2]]]);
  assert.deepEqual(lateNight(groups, "2027-01-01", "Europe/London", "all", none), []);
});

test("đang đá: lấy mọi trận bất kể ngày; chưa có thì nêu trận gần nhất, bỏ trận hoãn và chưa chốt giờ", () => {
  const groups = [g("a", [m(1, "2027-01-01T15:00:00Z"), m(2, "2027-01-02T15:00:00Z")]), g("b", [m(3, "2027-01-01T18:00:00Z"), m(4, "2027-01-01T17:30:00Z", { off: true }), m(5, "2027-01-01T17:40:00Z", { confirmed: false })])];
  assert.deepEqual(ids(playingNow(groups, new Map([[1, "live"], [3, "done"]]))), [["a", [1]]]);
  assert.deepEqual(comingUp(groups, Date.parse("2027-01-01T17:00:00Z"), none).map((x) => [x.m.id, x.league]), [[3, "B"], [2, "A"]]);
});

test("xếp theo giờ: gộp các giải cùng giờ, chưa chốt giờ xuống cuối", () => {
  const groups = [g("a", [m(1, "2027-01-01T15:00:00Z"), m(2, "2027-01-01T00:00:00Z", { confirmed: false })]), g("b", [m(3, "2027-01-01T12:30:00Z"), m(4, "2027-01-01T15:00:00Z")])];
  assert.deepEqual(ids(byTime(groups, (x) => x.iso.slice(11, 16), "chưa")), [["12:30", [3]], ["15:00", [1, 4]], ["chưa", [2]]]);
});

test("trận đáng xem: cùng đỉnh hay cùng đáy bảng, đủ số vòng; ngang sức; đã đá hay hoãn thì thôi", () => {
  const r = (rank: number, played = 20) => ({ rank, played });
  assert.deepEqual([clashOf(r(2), r(5), 20), clashOf(r(2), r(6), 20), clashOf(r(16), r(20), 20), clashOf(r(15), r(20), 20)], ["top", null, "bottom", null]);
  assert.deepEqual([clashOf(r(1, 7), r(2), 20), clashOf(undefined, r(2), 20), clashOf(r(1), r(2), 8)], [null, null, null]);
  const base = m(1, "2027-01-01T15:00:00Z");
  assert.deepEqual([base, { ...base, clash: "top" as const }, { ...base, p: [0.37, 0.28, 0.35] as [number, number, number] }, { ...base, p: [0.5, 0.2, 0.3] as [number, number, number] }, { ...base, clash: "top" as const, done: true }, { ...base, clash: "top" as const, off: true as const }].map(worthWatching), [false, true, true, false, false, false]);
});

test("phút thi đấu: chạy tiếp tối đa ba phút kể từ lúc nghe nguồn, không đoán phút bù giờ", () => {
  const at = "2027-01-01T15:30:00Z", after = (min: number) => Date.parse(at) + min * 60_000;
  assert.deepEqual([minuteNow(30, at, after(0)), minuteNow(30, at, after(2)), minuteNow(30, at, after(40))], ["30’", "32’", "33’"]);
  assert.deepEqual([minuteNow(44, at, after(3)), minuteNow(45, at, after(0)), minuteNow(46, at, after(0)), minuteNow(89, at, after(3)), minuteNow(90, at, after(0))], ["45+’", "45+’", "46’", "90+’", "90+’"]);
  assert.equal(minuteNow(30, at, after(-1)), "30’", "đồng hồ máy người xem chạy chậm");
});

test("bàn vừa vào: nổi lên trong ba phút, biết đội nào, bàn bị huỷ thì nói là huỷ", () => {
  const at = (s: number) => new Date(Date.parse("2027-01-01T15:30:00Z") + s * 1000).toISOString(), now = Date.parse(at(0));
  const x = (h: number, a: number, s: number) => ({ score: [h, a] as [number, number], at: at(s) });
  assert.deepEqual(flashOf([x(0, 0, -900), x(0, 1, -60)], now), { kind: "goal", side: 1 });
  assert.deepEqual(flashOf([x(0, 0, -900), x(1, 0, -200), x(0, 0, -60)], now), { kind: "void", side: 0 });
  assert.deepEqual(flashOf([x(1, 0, -100), x(1, 0, -50)], now), { kind: "goal", side: 0 }, "đổi trạng thái sau bàn thắng không che bàn đó");
  assert.deepEqual([flashOf([x(0, 0, -60)], now), flashOf([x(0, 0, -900), x(1, 0, -200)], now), flashOf([], now), flashOf(undefined, now)], [null, null, null, null]);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
