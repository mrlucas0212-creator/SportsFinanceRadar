import type { Tiebreaker } from "../packages/engine/rules/league.ts";
import { inTable, standings, type Match, type Team } from "./football-view.ts";
import type { Locale } from "./i18n.ts";

/**
 * "Giả sử": người đọc tự chọn kết quả vòng tới, trang xếp lại bảng ngay trên máy họ bằng đúng phép xếp hạng của trang giải.
 * Không phải dự đoán và không dùng mô hình: chỉ là phép cộng điểm. Không lưu gì, không gửi gì đi.
 */
export type Guess = "home" | "draw" | "away";
/** Tỉ số gán cho mỗi lựa chọn: thắng tối thiểu 1–0, hoà 0–0. Trang phải nói rõ điều này vì hiệu số thật có thể khác. */
export const ASSUMED: Record<Guess, { home: number; away: number }> = { home: { home: 1, away: 0 }, draw: { home: 0, away: 0 }, away: { home: 0, away: 1 } };
const MAX_FIXTURES = 12;

/** Các trận của vòng sắp tới: vòng của trận chưa đá gần nhất. Trận hoãn, huỷ, chưa chốt giờ hoặc đã tới giờ thì không tính. */
export function nextRound(matches: Match[], now: number): Match[] {
  const ahead = matches
    .filter((m) => m.status === "scheduled" && m.kickoff_confirmed && Date.parse(m.kickoff_at) > now)
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id);
  const first = ahead[0];
  if (!first) return [];
  return (first.round === null ? ahead : ahead.filter((m) => m.round === first.round)).slice(0, MAX_FIXTURES);
}

/** Trận đã có tỉ số, gọn còn bốn con số: đội nhà, đội khách, bàn đội nhà, bàn đội khách. Cả mùa 380 trận thì mỗi trường thừa thêm chừng chục KB vào trang. */
export type PlayedRow = readonly [home: number, away: number, home_score: number, away_score: number];
export const packPlayed = (matches: Match[]): PlayedRow[] =>
  matches.flatMap((m) => (m.status === "finished" && m.home_score !== null && m.away_score !== null && inTable(m) ? [[m.home_team_id, m.away_team_id, m.home_score, m.away_score] as const] : []));
/** Dựng lại trận từ bản gọn, đủ cho phép xếp hạng. Mã trận âm để không trùng trận nào thật. */
export const unpackPlayed = (rows: readonly PlayedRow[]): Match[] =>
  rows.map(([home_team_id, away_team_id, home_score, away_score], i) => ({ id: -1 - i, round: null, kickoff_at: "", kickoff_confirmed: true, status: "finished", home_team_id, away_team_id, home_score, away_score, slug_vi: "", slug_en: "" }));

export type WhatIfRow = { team_id: number; rank: number; was: number; points: number; was_points: number; played: number };

/** Bảng sau khi cộng các kết quả giả định, kèm thứ hạng và điểm hiện tại của từng đội. Lựa chọn cho trận đã có kết quả thật thì bỏ qua. */
export function whatIf(teams: Team[], matches: Match[], tiebreakers: Tiebreaker[] | null, guesses: Record<number, Guess | undefined>): WhatIfRow[] {
  const now = new Map(standings(teams, matches, tiebreakers).map((r) => [r.team_id, r]));
  const imagined = matches.map((m): Match => {
    const guess = guesses[m.id];
    return guess && m.status === "scheduled" ? { ...m, status: "finished", home_score: ASSUMED[guess].home, away_score: ASSUMED[guess].away } : m;
  });
  return standings(teams, imagined, tiebreakers).map((r) => {
    const before = now.get(r.team_id)!;
    return { team_id: r.team_id, rank: r.rank, was: before.rank, points: r.points, was_points: before.points, played: r.played };
  });
}

export const whatIfText = (locale: Locale) =>
  locale === "vi"
    ? {
        title: "Giả sử",
        lead: "Chọn kết quả các trận sắp tới để xem bảng xếp hạng sẽ ra sao.",
        fixtures: "Các trận sắp tới",
        draw: "Hoà",
        win: (team: string) => `${team} thắng`,
        reset: "Xoá lựa chọn",
        see: "Xem bảng",
        table: "Bảng nếu các kết quả này xảy ra",
        rank: "Hạng", change: "Đổi", team: "Đội", played: "Tr", points: "Đ",
        up: (n: number) => `lên ${n} bậc`, down: (n: number) => `xuống ${n} bậc`, same: "giữ nguyên",
        none: "Chưa chọn trận nào: bảng dưới đây là bảng hiện tại.",
        summary: (picked: number, moved: number, leader: string, points: number) =>
          `Với ${picked} kết quả bạn chọn: ${moved} đội đổi thứ hạng; ${leader} đứng đầu với ${points} điểm.`,
        note: "Đây là phép cộng điểm, không phải dự đoán và không dùng Radar AI. Đội thắng được tính tỉ số 1–0, trận hoà 0–0; tỉ số thật khác đi thì thứ tự giữa các đội bằng điểm có thể khác. Lựa chọn không được lưu và không gửi đi đâu.",
        empty: "Chưa có trận sắp tới nào đã chốt giờ.",
      }
    : {
        title: "What if",
        lead: "Pick results for the coming matches to see how the table would look.",
        fixtures: "Coming matches",
        draw: "Draw",
        win: (team: string) => `${team} win`,
        reset: "Clear picks",
        see: "See the table",
        table: "The table if these results happen",
        rank: "Pos", change: "Move", team: "Team", played: "P", points: "Pts",
        up: (n: number) => `up ${n}`, down: (n: number) => `down ${n}`, same: "no change",
        none: "No match picked yet: the table below is the current one.",
        summary: (picked: number, moved: number, leader: string, points: number) =>
          `With your ${picked} ${picked === 1 ? "result" : "results"}: ${moved} ${moved === 1 ? "team changes" : "teams change"} position; ${leader} lead with ${points} points.`,
        note: "This is adding up points, not a prediction, and it does not use Radar AI. A win counts as 1–0 and a draw as 0–0; with other scores, the order of teams level on points may differ. Your picks are not saved and are not sent anywhere.",
        empty: "No coming match has a confirmed kick-off time yet.",
      };
