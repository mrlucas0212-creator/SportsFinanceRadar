import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarPath, teamCalendar } from "./calendar.ts";
import type { Match, Team } from "./football-view.ts";

const teams: Team[] = [{ id: 1, slug: "a", name: "Brighton & Hove Albion", short_name: "Brighton" }, { id: 2, slug: "b", name: "Nottingham Forest; FC", short_name: "Forest" }, { id: 3, slug: "c", name: "C", short_name: "C" }];
const m = (id: number, home: number, away: number, at: string, extra: Partial<Match> = {}): Match => ({ id, round: "18", kickoff_at: at, kickoff_confirmed: true, status: "scheduled",
  home_team_id: home, away_team_id: away, home_score: null, away_score: null, slug_vi: `tran-${id}`, slug_en: `match-${id}`, ...extra });
const input = { team: teams[0]!, league: "Ngoại hạng Anh", season: "2026/27", teams, origin: "https://example.test", stamp: Date.parse("2026-12-23T10:00:00Z"),
  matches: [m(2, 2, 1, "2026-12-30T15:00:00Z", { kickoff_confirmed: false }), m(1, 1, 2, "2026-12-26T12:30:00Z"), m(3, 2, 3, "2026-12-27T15:00:00Z"),
    m(4, 1, 3, "2026-12-20T15:00:00Z", { status: "finished", home_score: 2, away_score: 1 }), m(5, 3, 1, "2027-01-02T15:00:00Z", { status: "cancelled" }), m(6, 1, 3, "2027-01-05T20:00:00Z", { status: "postponed" })] };

test("tệp lịch của đội: chỉ trận của đội, theo thứ tự giờ; trận chưa chốt giờ là sự kiện cả ngày; trận đã đá có tỉ số; bỏ trận huỷ", () => {
  const ics = teamCalendar("vi", input);
  const events = ics.split("BEGIN:VEVENT").slice(1).map((e) => e.replace(/\r\n /g, ""));
  assert.deepEqual(events.map((e) => /UID:(.*)\r/.exec(e)![1]), ["match-4@lucas-sport", "match-1@lucas-sport", "match-2@lucas-sport", "match-6@lucas-sport"]);
  assert.match(events[0]!, /SUMMARY:Brighton & Hove Albion 2–1 C\r\n/);
  assert.match(events[1]!, /DTSTART:20261226T123000Z\r\nDTEND:20261226T143000Z\r\nSUMMARY:Brighton & Hove Albion – Nottingham Forest\\; FC\r\n/);
  assert.match(events[1]!, /DESCRIPTION:Ngoại hạng Anh\\, Vòng 18\\nSố liệu và dự đoán của Radar AI: https:\/\/example.test\/vi\/tran-dau\/tran-1\r\n/);
  assert.match(events[1]!, /STATUS:CONFIRMED/);
  assert.match(events[2]!, /DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20261231\r\n/);
  assert.match(events[2]!, /Giờ bóng lăn chưa chốt[^]*STATUS:TENTATIVE/);
  assert.match(events[3]!, /Trận bị hoãn[^]*STATUS:TENTATIVE/);
});

test("tệp lịch đúng khuôn: dòng kết thúc bằng CRLF, không dòng nào quá 75 byte, bản tiếng Anh dùng đường dẫn tiếng Anh", () => {
  const ics = teamCalendar("en", input);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics));
  assert.ok(ics.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  assert.match(ics.replace(/\r\n /g, ""), /URL:https:\/\/example.test\/en\/matches\/match-1\r\n/);
  assert.deepEqual([calendarPath("vi", "arsenal"), calendarPath("en", "arsenal")], ["/vi/doi-bong/arsenal/lich.ics", "/en/teams/arsenal/fixtures.ics"]);
});

test("trận Champions League nằm chung tệp lịch, ghi đúng tên cúp và lượt; đối thủ ngoài giải vẫn có tên", () => {
  const cup = { teams: [teams[0]!, { id: 9, slug: "n", name: "SSC Napoli", short_name: "Napoli" }], matches: [m(50, 9, 1, "2026-12-28T20:00:00Z", { round: "7" }), m(51, 9, 2, "2026-12-28T20:00:00Z"), m(52, 1, 9, "2027-05-29T19:00:00Z", { round: "final" })] };
  const events = teamCalendar("vi", { ...input, cup }).replace(/\r\n /g, "").split("BEGIN:VEVENT").slice(1);
  assert.deepEqual(events.map((e) => /UID:match-(\d+)/.exec(e)![1]), ["4", "1", "50", "2", "6", "52"]);
  assert.match(events[2]!, /SUMMARY:SSC Napoli – Brighton & Hove Albion\r\nDESCRIPTION:Champions League\\, Lượt 7\\n/);
  assert.match(events[5]!, /DESCRIPTION:Champions League\\, Chung kết\\n/);
});
