import assert from "node:assert/strict";
import { test } from "node:test";
import { footballStatus, judge, watch, type Status } from "./status.ts";

const now = new Date("2026-12-24T12:00:00Z");
const ok: Status = {
  built_at: "2026-12-24T10:00:00Z",
  football: [{ league: "premier-league", matches: 380, finished: 180, last_result_at: "2026-12-22T20:00:00Z", next_kickoff_at: "2026-12-26T12:30:00Z", overdue: 0 }],
  finance: [{ slug: "ty-gia", frequency: "daily", latest_period: "2026-12-23", fetched_at: "2026-12-24T09:00:00Z", mode: "live" }, { slug: "cpi", frequency: "monthly", latest_period: "2026-11", fetched_at: "2026-12-24T09:00:00Z", mode: "live" }, { slug: "gdp", frequency: "yearly", latest_period: "2025", fetched_at: "2026-12-24T09:00:00Z", mode: "live" }],
};

test("mọi thứ còn tươi thì không có vấn đề", () => {
  assert.deepEqual(judge(ok, now), []);
});

test("trang dựng quá lâu, trận quá giờ chưa có kết quả, chuỗi số cũ hoặc số mẫu đều bị nêu", () => {
  const bad: Status = { built_at: "2026-12-23T20:00:00Z", football: [{ ...ok.football[0]!, overdue: 2 }], finance: [{ ...ok.finance[0]!, latest_period: "2026-12-01" }, { ...ok.finance[1]!, mode: "sample" }] };
  const problems = judge(bad, now);
  assert.equal(problems.length, 4);
  assert.match(problems[0]!, /16\.0 giờ/);
  assert.match(problems[1]!, /2 trận/);
  assert.match(problems[2]!, /ty-gia/);
  assert.match(problems[3]!, /số mẫu/);
});

test("tình trạng rỗng hoặc ngày dựng ở tương lai cũng là vấn đề", () => {
  assert.equal(judge({ built_at: "2026-12-25T00:00:00Z", football: [], finance: [] }, now).length, 3);
});

test("đếm trận quá giờ: chỉ trận đã chốt giờ, quá 6 tiếng, còn ở trạng thái sắp đá; trận hoãn không tính", () => {
  const s = footballStatus("x", [
    { kickoff_at: "2026-12-24T03:00:00Z", kickoff_confirmed: true, status: "scheduled" },
    { kickoff_at: "2026-12-24T09:00:00Z", kickoff_confirmed: true, status: "scheduled" },
    { kickoff_at: "2026-12-20T03:00:00Z", kickoff_confirmed: false, status: "scheduled" },
    { kickoff_at: "2026-12-20T03:00:00Z", kickoff_confirmed: true, status: "postponed" },
    { kickoff_at: "2026-12-22T20:00:00Z", kickoff_confirmed: true, status: "finished" },
    { kickoff_at: "2026-12-26T12:30:00Z", kickoff_confirmed: true, status: "scheduled" },
  ], now);
  assert.deepEqual(s, { league: "x", matches: 6, finished: 1, last_result_at: "2026-12-22T20:00:00Z", next_kickoff_at: "2026-12-26T12:30:00Z", overdue: 1 });
});

test("Radar AI lệch thực tế là cảnh báo riêng, không phải vấn đề của trang; từng giải cần lệch rõ hơn", () => {
  const h = (state: "ok" | "watch" | "few", z: number) => ({ window_days: 42, count: 60, brier: 0.66, baseline: 0.64, z, state });
  assert.deepEqual(watch(ok), [], "trang dựng trước khi có mục này");
  assert.deepEqual(watch({ ...ok, model: { all: h("ok", 0.5), leagues: [{ league: "la-liga", ...h("watch", 2) }] } }), [], "một giải lệch 2 lần sai số chưa đủ");
  const lines = watch({ ...ok, model: { all: h("watch", 1.9), leagues: [{ league: "la-liga", ...h("watch", 2.5) }, { league: "serie-a", ...h("few", 9) }] } });
  assert.equal(lines.length, 2);
  assert.match(lines[0]!, /mọi giải/);
  assert.match(lines[1]!, /la-liga/);
  assert.deepEqual(judge({ ...ok, model: { all: h("watch", 3), leagues: [] } }, now), []);
});

test("câu hỏi tài chính: báo khi quên mở, quên chấm hoặc quên cập nhật", () => {
  const at = new Date("2027-02-03T18:00:00Z");
  const base = { ...ok, built_at: at.toISOString(), finance: ok.finance.map((f) => ({ ...f, latest_period: "2027-02-02" })) };
  const found = (closes_on: string | null, period: string | null) => judge({ ...base, questions: [{ slug: "eur-usd", closes_on, period }] }, at).filter((p) => p.startsWith("Câu hỏi"));
  assert.deepEqual(found("2027-02-26", "2027-02-02"), []);
  assert.deepEqual(found("2027-01-29", "2027-01-28"), [], "vừa qua ngày chốt thì còn chờ nguồn");
  assert.match(found(null, null)[0]!, /không có câu nào/);
  assert.match(found("2027-01-27", "2027-01-26")[0]!, /chưa chấm/);
  assert.match(found("2027-02-26", "2027-01-20")[0]!, /đã 14 ngày/);
  const once = (closes_on: string | null) => judge({ ...base, questions: [{ slug: "fed-funds-rate", closes_on, period: null, locked_once: true }] }, at).filter((p) => p.startsWith("Câu hỏi"));
  assert.deepEqual(once("2027-03-17"), [], "câu khoá một lần không cần số mới");
  assert.match(once(null)[0]!, /không có câu nào/);
  assert.match(once("2027-01-27")[0]!, /chưa chấm/);
});
