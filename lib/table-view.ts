import { attackDefence, type Strength } from "../packages/engine/index/attack-defence.ts";
import { rankTeams, type LeagueRules, type TableRow, type Tiebreaker } from "../packages/engine/rules/league.ts";
import { DEFAULT_ORDER, resultFor, type Match, type Result, type Team } from "./football-view.ts";

type Played = Match & { home_score: number; away_score: number };
const isPlayed = (m: Match): m is Played => m.status === "finished" && m.home_score !== null && m.away_score !== null;
const byTime = (a: Match, b: Match) => a.kickoff_at.localeCompare(b.kickoff_at) || a.id - b.id;

export type VenueRow = TableRow & { rank: number };

/**
 * Bảng chỉ tính trận sân nhà, hoặc chỉ trận sân khách. Xếp theo điểm, hiệu số, bàn thắng; bằng cả ba thì đồng hạng.
 * Không dùng thứ tự phân định của điều lệ: đối đầu trực tiếp không có nghĩa khi mỗi đội chỉ được tính một nửa số trận.
 */
export function venueStandings(teams: Team[], matches: Match[], side: "home" | "away"): VenueRow[] {
  const rows = new Map<number, TableRow>(teams.map((t) => [t.id, { team_id: t.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }]));
  for (const m of matches.filter(isPlayed)) {
    const row = rows.get(side === "home" ? m.home_team_id : m.away_team_id);
    if (!row) continue;
    const [gf, ga] = side === "home" ? [m.home_score, m.away_score] : [m.away_score, m.home_score];
    row.played++;
    row.gf += gf;
    row.ga += ga;
    if (gf > ga) { row.won++; row.points += 3; } else if (gf === ga) { row.drawn++; row.points += 1; } else row.lost++;
  }
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const key = (r: TableRow) => [r.points, r.gf - r.ga, r.gf] as const;
  const sorted = [...rows.values()].sort((a, b) => key(b)[0] - key(a)[0] || key(b)[1] - key(a)[1] || key(b)[2] - key(a)[2] || name.get(a.team_id)!.localeCompare(name.get(b.team_id)!));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || key(r).some((v, k) => v !== key(sorted[i - 1]!)[k])) rank = i + 1;
    return { ...r, rank };
  });
}

export type RankStep = { n: number; rank: number; points: number; date: string; opponent_id: number; at_home: boolean; result: Result; score: string };

/**
 * Hạng của một đội sau từng trận đội đã đá, theo thứ tự thời gian. Bảng ở mỗi mốc gồm mọi trận của giải đã xong tính tới giờ bóng lăn của trận đó,
 * nên đội đá bù muộn có thể bị các đội đá nhiều trận hơn vượt qua: đúng như bảng thật vào ngày hôm ấy.
 */
export function rankHistory(teams: Team[], matches: Match[], tiebreakers: Tiebreaker[] | null, teamId: number): RankStep[] {
  const rules: LeagueRules = { points: { win: 3, draw: 1, loss: 0 }, tiebreakers: tiebreakers ?? DEFAULT_ORDER, deductions: [], slots: [] };
  const played = matches.filter(isPlayed).sort(byTime);
  const ids = teams.map((t) => t.id);
  const steps: RankStep[] = [];
  played.forEach((m, i) => {
    if (m.home_team_id !== teamId && m.away_team_id !== teamId) return;
    // Các trận cùng giờ bóng lăn được tính chung một mốc.
    let end = i + 1;
    while (end < played.length && played[end]!.kickoff_at === m.kickoff_at) end++;
    const groups = rankTeams(ids, played.slice(0, end), rules);
    let rank = 1;
    for (const g of groups) {
      const mine = g.find((r) => r.team_id === teamId);
      if (mine) {
        const home = m.home_team_id === teamId;
        steps.push({ n: steps.length + 1, rank, points: mine.points, date: m.kickoff_at, opponent_id: home ? m.away_team_id : m.home_team_id, at_home: home,
          result: resultFor(teamId, m)!, score: home ? `${m.home_score}–${m.away_score}` : `${m.away_score}–${m.home_score}` });
        break;
      }
      rank += g.length;
    }
  });
  return steps;
}

export type StrengthPoint = { team_id: number; name: string; short_name: string; code: string | null; slug: string; attack: number; concede: number; played: number; attack_rank: number; defence_rank: number };

/** Sức công và sức thủ của mọi đội trong giải, kèm thứ hạng từng mặt. Cần mỗi đội đá ít nhất `minPlayed` trận. */
export function strengthPoints(teams: Team[], matches: Match[], minPlayed = 5): { points: StrengthPoint[]; home_goals: number; away_goals: number; matches: number } | null {
  const fit = attackDefence(teams.map((t) => t.id), matches.filter(isPlayed));
  if (!fit || fit.teams.some((t) => t.played < minPlayed)) return null;
  const order = (pick: (t: Strength) => number) => new Map([...fit.teams].sort((a, b) => pick(a) - pick(b)).map((t, i) => [t.team_id, i + 1]));
  const byAttack = order((t) => -t.attack), byDefence = order((t) => t.concede);
  const points = fit.teams.map((s) => {
    const team = teams.find((t) => t.id === s.team_id)!;
    return { ...s, name: team.name, short_name: team.short_name, code: team.code ?? null, slug: team.slug, attack_rank: byAttack.get(s.team_id)!, defence_rank: byDefence.get(s.team_id)! };
  });
  return { points, home_goals: fit.home_goals, away_goals: fit.away_goals, matches: fit.matches };
}
