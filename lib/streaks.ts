import type { Locale } from "./i18n.ts";

/**
 * Chuỗi trận đang diễn ra của một đội, rút từ kết quả: chuỗi thắng, bất bại, thua, không thắng, sạch lưới, tịt ngòi.
 * Hàm thuần; chỉ kể chuỗi đủ dài để đáng nói, và không kể hai chuỗi nói cùng một điều.
 */
type Played = { kickoff_at: string; home_team_id: number; away_team_id: number; home_score: number | null; away_score: number | null };
export type RunKind = "wins" | "unbeaten" | "losses" | "winless" | "clean" | "blank";
export type Run = { kind: RunKind; length: number };

/** Ngưỡng tối thiểu để một chuỗi được nhắc tới. */
export const RUN_MIN: Record<RunKind, number> = { wins: 3, unbeaten: 5, losses: 3, winless: 4, clean: 3, blank: 3 };

export function currentRuns(matches: readonly Played[], teamId: number, limit = 2): Run[] {
  const mine = matches
    .filter((m) => (m.home_team_id === teamId || m.away_team_id === teamId) && m.home_score !== null && m.away_score !== null)
    .sort((a, b) => b.kickoff_at.localeCompare(a.kickoff_at))
    .map((m) => (m.home_team_id === teamId ? { scored: m.home_score!, conceded: m.away_score! } : { scored: m.away_score!, conceded: m.home_score! }));
  const run = (test: (m: { scored: number; conceded: number }) => boolean) => { const stop = mine.findIndex((m) => !test(m)); return stop === -1 ? mine.length : stop; };
  const length: Record<RunKind, number> = {
    wins: run((m) => m.scored > m.conceded), unbeaten: run((m) => m.scored >= m.conceded), losses: run((m) => m.scored < m.conceded),
    winless: run((m) => m.scored <= m.conceded), clean: run((m) => m.conceded === 0), blank: run((m) => m.scored === 0),
  };
  const out: Run[] = [];
  const add = (kind: RunKind) => { if (length[kind] >= RUN_MIN[kind]) out.push({ kind, length: length[kind] }); };
  add("wins");
  // Chuỗi bất bại chỉ đáng nói thêm khi dài hơn hẳn chuỗi thắng; chuỗi không thắng cũng vậy so với chuỗi thua.
  if (length.unbeaten >= length.wins + 2 || length.wins < RUN_MIN.wins) add("unbeaten");
  add("losses");
  if (length.winless >= length.losses + 2 || length.losses < RUN_MIN.losses) add("winless");
  add("clean");
  add("blank");
  return out.slice(0, limit);
}

const WORDS: Record<Locale, Record<RunKind, (name: string, n: number) => string>> = {
  vi: {
    wins: (name, n) => `${name} đang thắng ${n} trận liên tiếp ở giải.`,
    unbeaten: (name, n) => `${name} bất bại ${n} trận gần nhất ở giải.`,
    losses: (name, n) => `${name} đang thua ${n} trận liên tiếp ở giải.`,
    winless: (name, n) => `${name} chưa thắng trong ${n} trận gần nhất ở giải.`,
    clean: (name, n) => `${name} giữ sạch lưới ${n} trận liên tiếp ở giải.`,
    blank: (name, n) => `${name} không ghi bàn trong ${n} trận liên tiếp ở giải.`,
  },
  en: {
    wins: (name, n) => `${name} have won ${n} league matches in a row.`,
    unbeaten: (name, n) => `${name} are unbeaten in ${n} league matches.`,
    losses: (name, n) => `${name} have lost ${n} league matches in a row.`,
    winless: (name, n) => `${name} are winless in ${n} league matches.`,
    clean: (name, n) => `${name} have kept ${n} league clean sheets in a row.`,
    blank: (name, n) => `${name} have failed to score in ${n} straight league matches.`,
  },
};
export const runText = (locale: Locale, name: string, runs: readonly Run[]): string[] => runs.map((r) => WORDS[locale][r.kind](name, r.length));
export const RUN_TITLE: Record<Locale, string> = { vi: "Chuỗi trận đang diễn ra", en: "Current runs" };
