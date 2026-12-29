import { CUP_NAME, cupRound } from "./cup-view.ts";
import type { Match, Team } from "./football-view.ts";
import type { Locale } from "./i18n.ts";
import { matchPath } from "./match-view.ts";
import { teamPath } from "./football-view.ts";

/**
 * Tệp lịch (.ics, RFC 5545) cho lịch thi đấu của một đội: ứng dụng lịch nào cũng mở được, không cần tài khoản.
 * Hàm thuần: `stamp` là giờ dựng tệp do nơi gọi đưa vào.
 */
const TEXT = {
  vi: { file: "lich.ics", name: (team: string, season: string) => `${team}: lịch thi đấu ${season}`, link: "Thêm lịch thi đấu vào ứng dụng lịch (.ics)",
    round: (r: string) => `Vòng ${r}`, unconfirmed: "Giờ bóng lăn chưa chốt; mới có ngày dự kiến.", postponed: "Trận bị hoãn, chưa có ngày mới.", more: "Số liệu và dự đoán của Radar AI" },
  en: { file: "fixtures.ics", name: (team: string, season: string) => `${team}: ${season} fixtures`, link: "Add fixtures to your calendar app (.ics)",
    round: (r: string) => `Matchday ${r}`, unconfirmed: "Kick-off time not confirmed; provisional date only.", postponed: "Postponed; no new date yet.", more: "Data and Radar AI prediction" },
} as const;

export const calendarPath = (locale: Locale, slug: string) => `${teamPath(locale, slug)}/${TEXT[locale].file}`;
export const calendarLinkText = (locale: Locale) => TEXT[locale].link;

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");

/** Dòng dài quá 75 byte phải gập, dòng nối bắt đầu bằng một dấu cách; không cắt giữa một ký tự nhiều byte. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "", bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

export function teamCalendar(locale: Locale, input: { team: Team; league: string; season: string; teams: Team[]; matches: Match[]; /** Cúp châu Âu đội đang dự: trận nằm chung một tệp lịch. */ cup?: { teams: Team[]; matches: Match[] } | null; origin: string; stamp: number }): string {
  const text = TEXT[locale];
  const names = new Map([...(input.cup?.teams ?? []), ...input.teams].map((t) => [t.id, t.name]));
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sports Finance Radar//Fixtures//" + locale.toUpperCase(), "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(text.name(input.team.name, input.season))}`];
  const inCup = new Set(input.cup?.matches);
  const mine = [...input.matches, ...inCup].filter((m) => (m.home_team_id === input.team.id || m.away_team_id === input.team.id) && m.status !== "cancelled")
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id);
  for (const m of mine) {
    const home = names.get(m.home_team_id) ?? "?", away = names.get(m.away_team_id) ?? "?";
    const start = Date.parse(m.kickoff_at);
    const played = m.status === "finished" && m.home_score !== null && m.away_score !== null;
    const timed = m.kickoff_confirmed || played;
    const url = input.origin + matchPath(locale, m);
    const notes = [(inCup.has(m) ? [CUP_NAME, cupRound(locale, m)] : [input.league, m.round ? text.round(m.round) : null]).filter(Boolean).join(", "),
      ...(m.status === "postponed" ? [text.postponed] : timed ? [] : [text.unconfirmed]), `${text.more}: ${url}`];
    lines.push("BEGIN:VEVENT", `UID:match-${m.id}@lucas-sport`, `DTSTAMP:${utc(input.stamp)}`,
      // Chưa chốt giờ thì ghi sự kiện cả ngày: không bịa một giờ bóng lăn.
      ...(timed ? [`DTSTART:${utc(start)}`, `DTEND:${utc(start + 2 * 3_600_000)}`] : [`DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(start + 86_400_000)}`]),
      `SUMMARY:${escape(played ? `${home} ${m.home_score}–${m.away_score} ${away}` : `${home} – ${away}`)}`,
      `DESCRIPTION:${escape(notes.join("\n"))}`, `URL:${url}`, `STATUS:${timed && m.status !== "postponed" ? "CONFIRMED" : "TENTATIVE"}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
