import type { Match } from "./football-view.ts";
import { outingsBefore } from "./team-features.ts";

/** Bối cảnh của trận rút từ lịch và kết quả: mật độ thi đấu, thành tích khi nghỉ ngắn, điểm thật so với kỳ vọng. Hàm thuần. */
type Lang = "vi" | "en";
const DAY = 86_400_000;
const of = (matches: readonly Match[], teamId: number) => matches.filter((m) => m.home_team_id === teamId || m.away_team_id === teamId);

/** Số trận của đội trong `days` ngày trước giờ bóng lăn (không tính trận này), theo lịch đầy đủ của giải. Chỉ đếm trận ở giải này. */
export const recentLoad = (calendar: readonly Match[], teamId: number, kickoffAt: string, days = 14): number =>
  outingsBefore(calendar, teamId, kickoffAt).filter((m) => Date.parse(m.kickoff_at) >= Date.parse(kickoffAt) - days * DAY).length;

export type RestRecord = { played: number; won: number; drawn: number; lost: number };
/** Thành tích mùa này ở những trận đội đá sau khi nghỉ không quá `maxRest` ngày. */
export function shortRestRecord(prior: readonly Match[], teamId: number, maxRest = 4): RestRecord {
  const games = of(prior, teamId).filter((m) => m.status === "finished" && m.home_score !== null && m.away_score !== null).toSorted((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
  const record = { played: 0, won: 0, drawn: 0, lost: 0 };
  games.forEach((m, i) => {
    if (i === 0 || Math.floor((Date.parse(m.kickoff_at) - Date.parse(games[i - 1]!.kickoff_at)) / DAY) > maxRest) return;
    const mine = m.home_team_id === teamId ? m.home_score! : m.away_score!, theirs = m.home_team_id === teamId ? m.away_score! : m.home_score!;
    record.played++;
    if (mine > theirs) record.won++; else if (mine === theirs) record.drawn++; else record.lost++;
  });
  return record;
}

/** Câu về lịch đấu của một đội; chỉ nói khi có điều đáng nói (nghỉ ngắn, hoặc lịch dày). */
export function scheduleLines(locale: Lang, name: string, x: { rest: number | null; load: number; record: RestRecord; maxRest?: number }): string[] {
  const maxRest = x.maxRest ?? 4, lines: string[] = [];
  const short = x.rest !== null && x.rest <= maxRest;
  if (x.load >= 3) lines.push(locale === "vi" ? `${name} đá trận thứ ${x.load + 1} ở giải trong 14 ngày.` : `This is ${name}'s match number ${x.load + 1} in the league in 14 days.`);
  if (short && x.record.played >= 3) {
    const r = x.record;
    lines.push(locale === "vi"
      ? `${name} đá trận này chỉ ${x.rest} ngày sau trận trước ở giải. Mùa này, khi nghỉ không quá ${maxRest} ngày giữa hai trận ở giải, đội thắng ${r.won}, hoà ${r.drawn}, thua ${r.lost}.`
      : `${name} play this match only ${x.rest} days after their previous league match. This season, with ${maxRest} days or fewer between league matches, they have won ${r.won}, drawn ${r.drawn} and lost ${r.lost}.`);
  } else if (short) lines.push(locale === "vi" ? `${name} đá trận này chỉ ${x.rest} ngày sau trận trước ở giải.` : `${name} play this match only ${x.rest} days after their previous league match.`);
  return lines;
}

export type Luck = { played: number; points: number; expected: number; diff: number };
/** Câu "điểm thật so với kỳ vọng"; cần ít nhất 8 trận. Chênh dưới 2 điểm coi như đúng kỳ vọng. */
export function luckLine(locale: Lang, name: string, row: Luck | undefined): string | null {
  if (!row || row.played < 8) return null;
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const one = (v: number) => Math.abs(v).toLocaleString(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const expected = row.expected.toLocaleString(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (locale === "vi") {
    const head = `${name} có ${row.points} điểm sau ${row.played} trận, Radar AI kỳ vọng ${expected}`;
    return Math.abs(row.diff) < 2 ? `${head}: gần đúng kỳ vọng.` : `${head}: ${row.diff > 0 ? "hơn" : "kém"} ${one(row.diff)} điểm.`;
  }
  const head = `${name} have ${row.points} points from ${row.played} matches against ${expected} expected by Radar AI`;
  return Math.abs(row.diff) < 2 ? `${head}: about as expected.` : `${head}: ${one(row.diff)} ${row.diff > 0 ? "more" : "fewer"}.`;
}

export const CONTEXT_TEXT: Record<Lang, { schedule: string; scheduleNote: string; luck: string; luckNote: string }> = {
  vi: {
    schedule: "Lịch đấu", scheduleNote: "Chỉ tính các trận ở giải này, không tính trận cúp và trận đội tuyển.",
    luck: "Điểm thật so với kỳ vọng", luckNote: "Điểm kỳ vọng = 3 × xác suất thắng + xác suất hoà, cộng qua các trận đã đá, theo xác suất Radar AI tính lại sau. Nhiều điểm hơn kỳ vọng có thể là may, cũng có thể là Radar AI đang đánh giá thấp đội; con số không phân biệt được hai điều đó.",
  },
  en: {
    schedule: "Schedule", scheduleNote: "Counts matches in this league only, not cup or international matches.",
    luck: "Points against expectation", luckNote: "Expected points = 3 × win probability + draw probability, summed over matches played, using Radar AI's after-the-fact probabilities. More points than expected may be luck, or Radar AI may be underrating the team; the number cannot tell the two apart.",
  },
};
