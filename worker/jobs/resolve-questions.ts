import { parseLeagueRules, rankTeams, type LeagueRules, type PlayedMatch } from "../../packages/engine/rules/league.ts";
import type { Json } from "../../packages/engine/core/result.ts";
import { MODELLED } from "./ingest-football.ts";
import type { DbMatch, PredictDeps, PredictStore } from "./predict-matches.ts";

export type ResolveStore = Pick<PredictStore, "seasonId" | "matches"> & {
  rules(seasonId: number): Promise<Json>;
  /** Loại của các câu hỏi cả mùa còn mở. */
  openQuestionKinds(seasonId: number): Promise<string[]>;
  /** Số câu hỏi vừa đóng; `null` khi cơ sở dữ liệu chưa có migration 0039. */
  resolveQuestions(seasonId: number, winners: Record<string, number[]>): Promise<number | null>;
};
export type ResolveDeps = { store: ResolveStore; provider: PredictDeps["provider"]; competitions?: PredictDeps["competitions"]; now?: Date; log?: (line: string) => void };

/** Chờ hai ngày sau trận cuối: tỉ số có thể còn được nhà cung cấp sửa. */
const SETTLE = 2 * 86_400_000;
const done = (m: DbMatch): m is DbMatch & { home_score: number; away_score: number } => m.status === "finished" && m.home_score !== null && m.away_score !== null;

/**
 * Đội đạt từng suất theo bảng xếp hạng cuối. Một nhóm đội bằng nhau ở mọi tiêu chí mà nằm vắt qua ranh giới của suất
 * thì bảng xếp hạng không quyết được (cần trận quyết định hay bốc thăm): suất đó vào `undecided`, không đoán.
 */
export function finalSlots(teamIds: number[], matches: PlayedMatch[], rules: LeagueRules): { winners: Record<string, number[]>; undecided: string[] } {
  const groups = rankTeams(teamIds, matches, rules);
  const winners: Record<string, number[]> = {};
  const undecided = new Set<string>();
  for (const slot of rules.slots) {
    winners[slot.label_key] ??= [];
    let first = 1;
    for (const group of groups) {
      const last = first + group.length - 1;
      if (first >= slot.from_rank && last <= slot.to_rank) winners[slot.label_key]!.push(...group.map((r) => r.team_id));
      else if (last >= slot.from_rank && first <= slot.to_rank) undecided.add(slot.label_key);
      first = last + 1;
    }
  }
  for (const kind of undecided) delete winners[kind];
  return { winners, undecided: [...undecided] };
}

/** Đóng các câu hỏi cả mùa của những giải đã đá xong. Chưa xong thì không làm gì; đã đóng thì không đóng lại. */
export async function resolveQuestions(deps: ResolveDeps): Promise<{ warnings: string[] }> {
  const { store, provider, now = new Date(), log = console.log } = deps;
  const warnings: string[] = [];
  for (const c of deps.competitions ?? MODELLED) {
    try {
      const seasonId = await store.seasonId(provider.name, c.key);
      if (seasonId === null) continue;
      const open = await store.openQuestionKinds(seasonId);
      if (open.length === 0) continue;
      const rulesJson = await store.rules(seasonId);
      if (rulesJson === null) continue;
      const everything = (await store.matches(seasonId)).filter((m) => m.status !== "cancelled");
      // Cúp liên giải: câu hỏi chỉ nói về vòng phân hạng (trận có `round` là số), như ở việc mô phỏng.
      const all = c.shared_with ? everything.filter((m) => /^\d+$/.test(m.round ?? "")) : everything;
      if (all.length === 0 || !all.every(done)) continue;
      if (Math.max(...all.map((m) => Date.parse(m.kickoff_at))) + SETTLE > now.getTime()) continue;
      const rules = parseLeagueRules(rulesJson);
      const { winners, undecided } = finalSlots([...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))], all, rules);
      for (const kind of undecided) if (open.includes(kind)) warnings.push(`resolve:${c.code}: suất "${kind}" có đội bằng nhau ở mọi tiêu chí, cần người quyết định`);
      const ready = Object.fromEntries(Object.entries(winners).filter(([kind]) => open.includes(kind)));
      if (Object.keys(ready).length === 0) continue;
      const closed = await store.resolveQuestions(seasonId, ready);
      if (closed === null) warnings.push(`resolve:${c.code}: mùa đã xong nhưng cơ sở dữ liệu chưa có migration 0039`);
      else log(`Đóng câu hỏi ${c.code}: ${closed} câu`);
    } catch (error) {
      warnings.push(`resolve:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { warnings };
}
