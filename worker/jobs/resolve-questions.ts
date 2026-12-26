import { parseLeagueRules, rankTeams, slotEdges, type LeagueRules, type PlayedMatch } from "../../packages/engine/rules/league.ts";
import type { Json } from "../../packages/engine/core/result.ts";
import { inTable } from "../../lib/football-view.ts";
import { hasKnockout, realTies } from "./forecast-season.ts";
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
 *
 * Giải có `tie_decider`: hai đội bằng điểm ở ranh giới thì thứ hạng do trận quyết định, không do thành tích đối đầu. `deciders` là các trận
 * đó; chưa đá, hay hoà trong 90 phút và nguồn không cho biết ai thắng luân lưu, thì cả nhóm vẫn là chưa quyết được.
 */
export function finalSlots(teamIds: number[], matches: PlayedMatch[], rules: LeagueRules, deciders: PlayedMatch[] = []): { winners: Record<string, number[]>; undecided: string[] } {
  const groups = rankTeams(teamIds, matches, rules);
  if (rules.tie_decider) for (const edge of slotEdges(rules, teamIds.length)) settle(groups, edge, deciders);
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

/** Xử lý ranh giới giữa hạng `edge` và `edge + 1`: đội thắng trận quyết định đứng trên; chưa rõ thì gộp hai đội thành một nhóm chưa phân định. */
function settle(groups: ReturnType<typeof rankTeams>, edge: number, deciders: PlayedMatch[]): void {
  let last = 0;
  const at = groups.findIndex((g) => (last += g.length) >= edge);
  // Ranh giới đã nằm giữa một nhóm bằng nhau mọi tiêu chí: để nguyên cho người quyết.
  if (last !== edge) return;
  const [up, down] = [groups[at]!, groups[at + 1]!];
  if (up[0]!.points !== down[0]!.points) return;
  const [a, b] = [up.at(-1)!, down[0]!];
  const game = up.length === 1 && down.length === 1 ? deciders.find((m) => (m.home_team_id === a.team_id && m.away_team_id === b.team_id) || (m.home_team_id === b.team_id && m.away_team_id === a.team_id)) : undefined;
  if (!game || game.home_score === game.away_score) groups.splice(at, 2, [...up, ...down]);
  else if ((game.home_score > game.away_score ? game.home_team_id : game.away_team_id) === b.team_id) groups.splice(at, 2, down, up);
}

/**
 * Đội đã tới từng chặng của nhánh đấu loại. Một chặng chỉ rõ khi đủ mặt mọi đội trong các cặp của vòng đó.
 * Ngôi vô địch theo tỉ số chung kết (gồm hiệp phụ); hoà, tức là đá luân lưu, thì để người quyết.
 */
export function stageWinners(matches: DbMatch[]): Record<string, number[]> {
  const ties = realTies(matches);
  const out: Record<string, number[]> = {};
  for (const [kind, round, count] of [["last16", "last-16", 16], ["quarter", "quarter-finals", 8], ["semi", "semi-finals", 4], ["final", "final", 2]] as const) {
    const teams = [...new Set(ties.filter((t) => t.round === round).flatMap((t) => t.teams))];
    if (teams.length === count) out[kind] = teams;
  }
  const winner = ties.find((t) => t.round === "final")?.winner;
  if (winner != null) out.title = [winner];
  return out;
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
      const rules = parseLeagueRules(rulesJson);
      // Giải có trận quyết định: trận đó không có số vòng, không được cộng vào bảng xếp hạng.
      const numbered = (m: DbMatch) => inTable({ round: m.round ?? null });
      const all = everything.filter(numbered);
      const deciders = rules.tie_decider ? everything.filter((m) => !numbered(m)).filter(done) : [];
      if (all.length === 0 || !all.every(done)) continue;
      if (Math.max(...all.map((m) => Date.parse(m.kickoff_at))) + SETTLE > now.getTime()) continue;
      const { winners: ranked, undecided } = finalSlots([...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))], all, rules, deciders);
      const later = c.shared_with && hasKnockout(rulesJson) ? everything.filter((m) => !numbered(m)) : [];
      const final = later.find((m) => m.round === "final" && done(m));
      const stages = stageWinners(later);
      // Chung kết vừa xong: chờ như các giải khác, vì tỉ số có thể còn được sửa.
      const settled = final && Date.parse(final.kickoff_at) + SETTLE <= now.getTime();
      if (!settled) delete stages.title;
      else if (!stages.title && open.includes("title")) warnings.push(`resolve:${c.code}: chung kết phân định bằng luân lưu, cần người chốt đội vô địch`);
      const winners = { ...ranked, ...stages };
      const why = rules.tie_decider ? "có đội bằng điểm, cần kết quả trận quyết định" : "có đội bằng nhau ở mọi tiêu chí";
      for (const kind of undecided) if (open.includes(kind)) warnings.push(`resolve:${c.code}: suất "${kind}" ${why}, cần người quyết định`);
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
