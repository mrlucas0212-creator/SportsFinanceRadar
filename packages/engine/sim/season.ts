import { scoreModel, scoreSampler } from "../core/poisson.ts";
import { createRng } from "../core/rng.ts";
import { rankTeams, type LeagueRules, type PlayedMatch } from "../rules/league.ts";

export type Fixture = { home_team_id: number; away_team_id: number; home_goals: number; away_goals: number };

export type SeasonInput = {
  team_ids: number[];
  played: PlayedMatch[];
  /** Trận còn lại kèm số bàn thắng kỳ vọng. Kết quả người dùng tự đặt thì đưa vào `played`. */
  fixtures: Fixture[];
  rules: LeagueRules;
  rho: number;
  seed: number;
  iterations: number;
};

export type SeasonForecast = {
  team_id: number;
  /** ranks[0] = xác suất về nhất. */
  ranks: number[];
  /** Xác suất theo từng suất trong luật giải: vô địch, dự cúp châu lục, xuống hạng… */
  slots: Record<string, number>;
  mean_points: number;
}[];

/** Mô phỏng phần còn lại của mùa. Đội bằng nhau ở mọi tiêu chí thì bốc thăm bằng chính bộ sinh số có hạt giống. */
export function simulateSeason(input: SeasonInput): SeasonForecast {
  const { team_ids, played, fixtures, rules, rho, seed, iterations } = input;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error("Số lần mô phỏng phải là số nguyên dương");
  if (new Set(team_ids).size !== team_ids.length) throw new Error("Danh sách đội bị lặp");
  if (rules.slots.some((s) => s.to_rank > team_ids.length)) throw new Error("Suất trong luật giải vượt quá số đội");

  const random = createRng(seed);
  const samplers = fixtures.map((f) => scoreSampler(scoreModel(f.home_goals, f.away_goals, rho)));
  const counts = new Map(team_ids.map((id) => [id, { ranks: new Array<number>(team_ids.length).fill(0), points: 0 }]));
  const season: PlayedMatch[] = [
    ...played,
    ...fixtures.map(({ home_team_id, away_team_id }) => ({ home_team_id, away_team_id, home_score: 0, away_score: 0 })),
  ];

  for (let n = 0; n < iterations; n++) {
    samplers.forEach((sample, k) => {
      const match = season[played.length + k]!;
      [match.home_score, match.away_score] = sample(random);
    });
    let rank = 0;
    for (const group of rankTeams(team_ids, season, rules)) {
      for (let k = group.length - 1; k > 0; k--) {
        const j = Math.floor(random() * (k + 1));
        [group[k], group[j]] = [group[j]!, group[k]!];
      }
      for (const row of group) {
        const c = counts.get(row.team_id)!;
        c.ranks[rank++]! += 1;
        c.points += row.points;
      }
    }
  }

  return team_ids.map((team_id) => {
    const c = counts.get(team_id)!;
    const ranks = c.ranks.map((x) => x / iterations);
    const slots: Record<string, number> = {};
    for (const s of rules.slots) {
      const hits = c.ranks.slice(s.from_rank - 1, s.to_rank).reduce((a, b) => a + b, 0);
      slots[s.label_key] = (slots[s.label_key] ?? 0) + hits / iterations;
    }
    return { team_id, ranks, slots, mean_points: c.points / iterations };
  });
}
