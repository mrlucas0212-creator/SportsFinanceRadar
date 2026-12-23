import { resultFor, type Match, type Result } from "./football-view.ts";

/**
 * So sánh hai đội trước một trận, chỉ từ tỉ số các trận của mùa đã xong trước giờ bóng lăn.
 * Mỗi dòng là một thước đo; `better` cho biết số cao hay thấp là tốt để người đọc khỏi đoán.
 */
export type CompareKey = "ppg" | "venue_ppg" | "scored" | "conceded" | "clean" | "blank";
export type CompareRow = { key: CompareKey; home: number; away: number; kind: "rate" | "share"; better: "high" | "low" };
export type Recent = { match: Match; opponent_id: number; at_home: boolean; goals_for: number; goals_against: number; result: Result };

const MIN_PLAYED = 3; // dưới ba trận thì tỉ lệ chưa nói được gì
const MIN_VENUE = 2;

type Tally = { played: number; points: number; scored: number; conceded: number; clean: number; blank: number };
function tally(prior: Match[], teamId: number, side?: "home" | "away"): Tally {
  const t: Tally = { played: 0, points: 0, scored: 0, conceded: 0, clean: 0, blank: 0 };
  for (const m of prior) {
    const home = m.home_team_id === teamId;
    if ((!home && m.away_team_id !== teamId) || m.home_score === null || m.away_score === null) continue;
    if (side && (side === "home") !== home) continue;
    const [gf, ga] = home ? [m.home_score, m.away_score] : [m.away_score, m.home_score];
    t.played++;
    t.points += gf > ga ? 3 : gf === ga ? 1 : 0;
    t.scored += gf;
    t.conceded += ga;
    if (ga === 0) t.clean++;
    if (gf === 0) t.blank++;
  }
  return t;
}

/** Các dòng so sánh. Rỗng khi một trong hai đội chưa đá đủ ba trận; dòng sân nhà–sân khách chỉ có khi mỗi bên đã có hai trận ở sân tương ứng. */
export function compareSides(prior: Match[], homeId: number, awayId: number): CompareRow[] {
  const [h, a] = [tally(prior, homeId), tally(prior, awayId)];
  if (h.played < MIN_PLAYED || a.played < MIN_PLAYED) return [];
  const [hv, av] = [tally(prior, homeId, "home"), tally(prior, awayId, "away")];
  const per = (x: number, n: number) => x / n;
  return [
    { key: "ppg", home: per(h.points, h.played), away: per(a.points, a.played), kind: "rate", better: "high" },
    ...(hv.played >= MIN_VENUE && av.played >= MIN_VENUE ? [{ key: "venue_ppg", home: per(hv.points, hv.played), away: per(av.points, av.played), kind: "rate", better: "high" } as const] : []),
    { key: "scored", home: per(h.scored, h.played), away: per(a.scored, a.played), kind: "rate", better: "high" },
    { key: "conceded", home: per(h.conceded, h.played), away: per(a.conceded, a.played), kind: "rate", better: "low" },
    { key: "clean", home: per(h.clean, h.played), away: per(a.clean, a.played), kind: "share", better: "high" },
    { key: "blank", home: per(h.blank, h.played), away: per(a.blank, a.played), kind: "share", better: "low" },
  ];
}

/** Các trận gần nhất của một đội trước trận này, mới nhất trước. */
export function recentMatches(prior: Match[], teamId: number, limit = 5): Recent[] {
  return prior
    .filter((m) => (m.home_team_id === teamId || m.away_team_id === teamId) && m.home_score !== null && m.away_score !== null)
    .sort((x, y) => y.kickoff_at.localeCompare(x.kickoff_at))
    .slice(0, limit)
    .map((m) => {
      const at_home = m.home_team_id === teamId;
      return { match: m, opponent_id: at_home ? m.away_team_id : m.home_team_id, at_home, goals_for: at_home ? m.home_score! : m.away_score!, goals_against: at_home ? m.away_score! : m.home_score!, result: resultFor(teamId, m)! };
    });
}
