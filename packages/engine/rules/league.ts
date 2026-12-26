import type { Json } from "../core/result.ts";

export const TIEBREAKERS = [
  "head_to_head_points",
  "head_to_head_goal_diff",
  "head_to_head_goals_for",
  "head_to_head_away_goals",
  "goal_diff",
  "goals_for",
  "wins",
  "away_goals",
  "away_wins",
  "opponent_points",
  "opponent_goal_diff",
  "opponent_goals_for",
] as const;
export type Tiebreaker = (typeof TIEBREAKERS)[number];

export type LeagueRules = {
  points: { win: number; draw: number; loss: number };
  /** Tiêu chí sau điểm số, đúng thứ tự trong điều lệ giải. */
  tiebreakers: Tiebreaker[];
  deductions: { team_id: number; points: number }[];
  slots: { label_key: string; from_rank: number; to_rank: number }[];
  /** Hai đội bằng điểm ở ranh giới của một suất thì đá trận quyết định, không dùng tiêu chí phụ (Serie A, NOIF điều 51). */
  tie_decider?: boolean;
};

export type PlayedMatch = { home_team_id: number; away_team_id: number; home_score: number; away_score: number };

type Obj = { [key: string]: Json | undefined };
const isObj = (v: Json | undefined): v is { [key: string]: Json } => typeof v === "object" && v !== null && !Array.isArray(v);

/** Đọc `seasons.rules`. Luật lạ hoặc thiếu thì ném lỗi: xếp hạng sai còn tệ hơn không xếp hạng. */
export function parseLeagueRules(json: Json): LeagueRules {
  const bad = (what: string): never => {
    throw new Error(`Luật giải không hợp lệ: ${what}`);
  };
  const num = (o: Obj, key: string): number => {
    const v = o[key];
    return typeof v === "number" && Number.isFinite(v) ? v : bad(key);
  };
  const list = (o: Obj, key: string): { [key: string]: Json }[] => {
    const v = o[key] ?? [];
    return Array.isArray(v) && v.every(isObj) ? (v as { [key: string]: Json }[]) : bad(key);
  };

  if (!isObj(json)) return bad("không phải object");
  if (json.schema_version !== 1) bad("schema_version");
  if (!isObj(json.points)) return bad("points");
  const order = json.tiebreakers;
  if (!Array.isArray(order) || order[0] !== "points") return bad("tiebreakers phải bắt đầu bằng points");
  const tiebreakers = order.slice(1).map((v) => TIEBREAKERS.find((known) => known === v) ?? bad(`tiêu chí ${String(v)}`));
  if (new Set(tiebreakers).size !== tiebreakers.length) bad("tiêu chí bị lặp");

  return {
    points: { win: num(json.points, "win"), draw: num(json.points, "draw"), loss: num(json.points, "loss") },
    tiebreakers,
    deductions: list(json, "deductions").map((d) => ({ team_id: num(d, "team_id"), points: num(d, "points") })),
    slots: list(json, "slots").map((s) => {
      const slot = { label_key: String(s.label_key ?? bad("label_key")), from_rank: num(s, "from_rank"), to_rank: num(s, "to_rank") };
      return slot.from_rank >= 1 && slot.to_rank >= slot.from_rank ? slot : bad("slots");
    }),
    ...(isObj(json.playoff) && json.playoff.tie_decider === true && { tie_decider: true }),
  };
}

/** Các ranh giới giữa hạng k và k+1 có quyết định một suất; trả về các k, tăng dần. */
export function slotEdges(rules: LeagueRules, teams: number): number[] {
  return [...new Set(rules.slots.flatMap((s) => [s.from_rank - 1, s.to_rank]))].filter((k) => k >= 1 && k < teams).sort((a, b) => a - b);
}

export type TableRow = {
  team_id: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
};

function buildRows(teamIds: Iterable<number>, matches: Iterable<PlayedMatch>, rules: LeagueRules): Map<number, TableRow> {
  const rows = new Map<number, TableRow>();
  for (const team_id of teamIds) rows.set(team_id, { team_id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 });
  const add = (row: TableRow, gf: number, ga: number) => {
    row.played += 1;
    row.gf += gf;
    row.ga += ga;
    if (gf > ga) {
      row.won += 1;
      row.points += rules.points.win;
    } else if (gf === ga) {
      row.drawn += 1;
      row.points += rules.points.draw;
    } else {
      row.lost += 1;
      row.points += rules.points.loss;
    }
  };
  for (const m of matches) {
    const home = rows.get(m.home_team_id);
    const away = rows.get(m.away_team_id);
    if (!home || !away) throw new Error(`Trận ${m.home_team_id}–${m.away_team_id} có đội ngoài giải`);
    add(home, m.home_score, m.away_score);
    add(away, m.away_score, m.home_score);
  }
  return rows;
}

/** Số bàn mỗi đội ghi khi đá sân khách trong các trận đã cho. */
function awayGoals(matches: Iterable<PlayedMatch>): Map<number, number> {
  const goals = new Map<number, number>();
  for (const m of matches) goals.set(m.away_team_id, (goals.get(m.away_team_id) ?? 0) + m.away_score);
  return goals;
}

function splitBy<T>(items: T[], value: (item: T) => number): T[][] {
  const groups: { v: number; items: T[] }[] = [];
  for (const item of [...items].sort((a, b) => value(b) - value(a))) {
    const v = value(item);
    const last = groups.at(-1);
    if (last && last.v === v) last.items.push(item);
    else groups.push({ v, items: [item] });
  }
  return groups.map((g) => g.items);
}

/**
 * Xếp hạng. Mỗi nhóm trong kết quả là các đội bằng nhau ở mọi tiêu chí (thường chỉ một đội).
 * Đối đầu tính trên các trận giữa những đội còn đang bằng nhau tại bước đó, và chỉ khi họ đã gặp nhau đủ hai lượt.
 */
export function rankTeams(teamIds: number[], matches: PlayedMatch[], rules: LeagueRules): TableRow[][] {
  const rows = buildRows(teamIds, matches, rules);
  for (const d of rules.deductions) {
    const row = rows.get(d.team_id);
    if (!row) throw new Error(`Điểm trừ cho đội ngoài giải: ${d.team_id}`);
    row.points -= d.points;
  }

  const resolve = (group: TableRow[], step: number): TableRow[][] => {
    const rule = rules.tiebreakers[step];
    if (group.length === 1 || !rule) return [group];
    let value: (row: TableRow) => number;
    if (rule === "goal_diff") value = (r) => r.gf - r.ga;
    else if (rule === "goals_for") value = (r) => r.gf;
    else if (rule === "wins") value = (r) => r.won;
    else if (rule === "away_goals") value = (r) => awayGoals(matches).get(r.team_id) ?? 0;
    else if (rule === "away_wins") value = (r) => matches.filter((m) => m.away_team_id === r.team_id && m.away_score > m.home_score).length;
    else if (rule === "opponent_points" || rule === "opponent_goal_diff" || rule === "opponent_goals_for") {
      // Thành tích gộp của các đối thủ đã gặp (thể thức một bảng chung, mỗi đội gặp một số đối thủ khác nhau).
      value = (r) => {
        let total = 0;
        for (const m of matches) {
          const opponent = m.home_team_id === r.team_id ? m.away_team_id : m.away_team_id === r.team_id ? m.home_team_id : null;
          const o = opponent === null ? undefined : rows.get(opponent);
          if (o) total += rule === "opponent_points" ? o.points : rule === "opponent_goal_diff" ? o.gf - o.ga : o.gf;
        }
        return total;
      };
    }
    else {
      const ids = new Set(group.map((r) => r.team_id));
      const between = matches.filter((m) => ids.has(m.home_team_id) && ids.has(m.away_team_id));
      // Đối đầu chỉ tính khi các đội đang bằng nhau đã đá đủ lượt đi và lượt về với nhau (điều lệ Ligue 1 nói rõ; các giải khác
      // cũng chỉ xét khi mùa kết thúc). Giữa mùa thì bỏ qua bước này và xét tiêu chí kế tiếp.
      const met = new Set(between.map((m) => `${m.home_team_id}:${m.away_team_id}`));
      if (met.size < ids.size * (ids.size - 1)) return resolve(group, step + 1);
      const mini = buildRows(ids, between, rules);
      value = (r) => {
        const h = mini.get(r.team_id)!;
        if (rule === "head_to_head_away_goals") return awayGoals(between).get(r.team_id) ?? 0;
        return rule === "head_to_head_points" ? h.points : rule === "head_to_head_goal_diff" ? h.gf - h.ga : h.gf;
      };
    }
    return splitBy(group, value).flatMap((g) => resolve(g, step + 1));
  };
  return splitBy([...rows.values()], (r) => r.points).flatMap((g) => resolve(g, 0));
}
