import { resultFor, type Match, type Result } from "./football-view.ts";
import { FEATURES, featuresBefore } from "./team-features.ts";

/**
 * So sánh hai đội trước một trận, chỉ từ tỉ số các trận của mùa đã xong trước giờ bóng lăn.
 * Mỗi dòng là một thước đo; `better` cho biết số cao hay thấp là tốt để người đọc khỏi đoán.
 */
export type CompareKey = "ppg" | "venue_ppg" | "scored" | "conceded" | "clean" | "blank";
export type CompareRow = { key: CompareKey; home: number; away: number; kind: "rate" | "share"; better: "high" | "low" };
export type Recent = { match: Match; opponent_id: number; at_home: boolean; goals_for: number; goals_against: number; result: Result };

const FAR = "9999-12-31T00:00:00Z"; // `prior` đã chỉ gồm các trận trước trận đang xem

/**
 * Các dòng so sánh, lấy từ bảng dữ kiện chung của đội (`featuresBefore`) nên luôn khớp với số gợi ý cho người viết.
 * Dòng nào một trong hai đội chưa đủ số trận tối thiểu của dữ kiện đó thì bỏ; dòng sân là sân nhà của chủ nhà so với sân khách của đội khách.
 */
export function compareSides(prior: Match[], homeId: number, awayId: number): CompareRow[] {
  const [h, a] = [featuresBefore(prior, homeId, FAR).values, featuresBefore(prior, awayId, FAR).values];
  const row = (key: CompareKey, home: number | undefined, away: number | undefined): CompareRow[] => {
    if (home === undefined || away === undefined) return [];
    const share = key === "clean" || key === "blank";
    return [{ key, home: share ? home / 100 : home, away: share ? away / 100 : away, kind: share ? "share" : "rate", better: FEATURES[key === "venue_ppg" ? "home_ppg" : key].better as "high" | "low" }];
  };
  if (h.ppg === undefined || a.ppg === undefined) return [];
  return [...row("ppg", h.ppg, a.ppg), ...row("venue_ppg", h.home_ppg, a.away_ppg), ...row("scored", h.scored, a.scored), ...row("conceded", h.conceded, a.conceded), ...row("clean", h.clean, a.clean), ...row("blank", h.blank, a.blank)];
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
