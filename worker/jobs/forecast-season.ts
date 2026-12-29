import { hashInputs } from "../../packages/engine/core/result.ts";
import { expectedGoals } from "../../packages/engine/index/lucas-index.ts";
import { deciderChance, parseMatchModelParams, rateSeasons, rateTogether, type SeasonHistory, type Strength } from "../../packages/engine/match/predict.ts";
import { parseLeagueRules } from "../../packages/engine/rules/league.ts";
import { createBracket, knownTies, STAGES, type KnownTie } from "../../packages/engine/sim/bracket.ts";
import { simulateSeason, simulateSeasonStakes, type MatchStakes, type SeasonForecast, type RankPoints } from "../../packages/engine/sim/season.ts";
import type { Json } from "../../packages/engine/core/result.ts";
import { inTable } from "../../lib/football-view.ts";
import { ProviderBlocked } from "../ingest/api-football/client.ts";
import { explainMoves, type Chances } from "./explain-moves.ts";
import { MODELLED } from "./ingest-football.ts";
import { cupBacktest, currentSeason, loadPast, loadShared, type DbMatch, type PredictDeps, type PredictStore } from "./predict-matches.ts";

export type ForecastRow = { kind: string; team_id: number; probability: number; cause: Json };
export type StakeRow = { match_id: number; team_id: number; kind: string; p_if_home: number | null; p_if_draw: number | null; p_if_away: number | null; n_home: number; n_draw: number; n_away: number };
export type Summary = { team_ranks: { team_id: number; ranks: number[] }[]; rank_points: RankPoints[] };
export type RatingRow = { team_id: number; rating: number; rating_sd: number; rank_in_competition: number };
export type ForecastStore = Pick<PredictStore, "startJob" | "finishJob" | "seasonId" | "matches" | "teamKeys" | "primaryModel"> & {
  rules(seasonId: number): Promise<Json>;
  /** Loại của các câu hỏi cả mùa còn mở. */
  openQuestionKinds(seasonId: number): Promise<string[]>;
  /** Mốc thời gian và mã băm đầu vào của các lần mô phỏng đã ghi cho mùa với phiên bản mô hình này. */
  runs(seasonId: number, modelVersionId: number): Promise<{ as_of: string; inputs_hash: string }[]>;
  /** `as_of` rỗng = bây giờ; có giá trị = lần tính lại sau cho một mốc trong quá khứ. */
  record(run: { season_id: number; model_version_id: number; seed: number; iterations: number; inputs_hash: string; rows: ForecastRow[]; as_of: string | null }): Promise<void>;
  /** Các trận đã có độ quan trọng trong lần mô phỏng mới nhất mang mã băm này. Ném lỗi khi cơ sở dữ liệu chưa có migration 0011. */
  stakeMatches(seasonId: number, modelVersionId: number, inputsHash: string): Promise<number[]>;
  recordStakes(seasonId: number, modelVersionId: number, inputsHash: string, rows: StakeRow[]): Promise<void>;
  /** Lần mô phỏng mới nhất mang mã băm này đã có tóm tắt chưa. Ném lỗi khi cơ sở dữ liệu chưa có migration 0013. */
  hasSummary(seasonId: number, modelVersionId: number, inputsHash: string): Promise<boolean>;
  recordSummary(seasonId: number, modelVersionId: number, inputsHash: string, summary: Summary): Promise<void>;
  /** Các mốc thời gian đã có Radar Index của những đội này với phiên bản mô hình này. */
  ratingDates(modelVersionId: number, teamIds: number[]): Promise<string[]>;
  recordRatings(modelVersionId: number, asOf: string, rows: RatingRow[]): Promise<void>;
};
export type ForecastDeps = {
  store: ForecastStore;
  provider: PredictDeps["provider"];
  competitions?: PredictDeps["competitions"];
  iterations?: number;
  /** Tính lại cho từng tuần từ đầu mùa, mỗi mốc chỉ dùng kết quả đã có tới lúc đó. Chạy một lần để biểu đồ có lịch sử. */
  backfill?: boolean;
  now?: Date;
  log?: (line: string) => void;
};

const WEEK = 7 * 86_400_000;
const STAKES_WINDOW = 10 * 86_400_000; // tính độ quan trọng cho các trận đá trong mười ngày tới: đủ phủ một vòng đấu
const STAKES_MAX = 20;

/** Đổi kết quả đếm của engine thành dòng ghi: mỗi đội trong trận, mỗi suất, ba xác suất theo kết quả trận. */
export function stakeRows(stakes: MatchStakes[], fixtures: { id: number; home_team_id: number; away_team_id: number }[]): StakeRow[] {
  return stakes.flatMap((s) => {
    const m = fixtures[s.fixture]!;
    const o = s.outcomes;
    const kinds = [...new Set([o.home, o.draw, o.away].flatMap((x) => Object.keys(x.home)))];
    return (["home", "away"] as const).flatMap((side) =>
      kinds.map((kind) => {
        const p = (x: typeof o.home) => (x.n > 0 ? round6(x[side][kind] ?? 0) : null);
        return { match_id: m.id, team_id: side === "home" ? m.home_team_id : m.away_team_id, kind, p_if_home: p(o.home), p_if_draw: p(o.draw), p_if_away: p(o.away), n_home: o.home.n, n_draw: o.draw.n, n_away: o.away.n };
      }),
    );
  });
}
const clamp = (x: number) => Math.min(Math.max(x, 0.15), 6);
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
const round4 = (x: number) => Math.round(x * 1e4) / 1e4;
const round1 = (x: number) => Math.round(x * 10) / 10;
const done = (m: DbMatch): m is DbMatch & { home_score: number; away_score: number } => m.status === "finished" && m.home_score !== null && m.away_score !== null;

const playedOf = (matches: DbMatch[]) => matches.filter(done);
const seedOf = (hash: string) => parseInt(hash.slice(0, 8), 16);
const chancesOf = (forecast: SeasonForecast): Chances => new Map(Object.keys(forecast[0]?.slots ?? {}).map((kind) => [kind, new Map(forecast.map((f) => [f.team_id, round6(f.slots[kind]!)]))]));

/** Các mốc thứ Ba 00:00 UTC từ sau trận đầu mùa tới trước `now`; bỏ mốc không có kết quả mới so với mốc trước. */
export function weeklyCutoffs(matches: DbMatch[], now: Date): string[] {
  const played = matches.filter(done).map((m) => Date.parse(m.kickoff_at)).sort((a, b) => a - b);
  if (played.length === 0) return [];
  const first = new Date(played[0]!);
  let t = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate() + ((9 - first.getUTCDay()) % 7 || 7));
  const out: string[] = [];
  let seen = 0;
  for (; t < now.getTime(); t += WEEK) {
    const count = played.filter((k) => k < t).length;
    if (count > seen) out.push(new Date(t).toISOString());
    seen = count;
  }
  return out;
}

/** Mùa giải có khai báo nhánh đấu loại (migration 0052) thì mô phỏng tới ngôi vô địch. */
export const hasKnockout = (rules: Json): boolean => typeof rules === "object" && rules !== null && !Array.isArray(rules) && typeof rules.knockout === "object" && rules.knockout !== null;

/** Các cặp đấu loại thật từ trận trong cơ sở dữ liệu. */
export const realTies = (matches: DbMatch[]): KnownTie[] =>
  knownTies([...matches].sort((a, b) => Date.parse(a.kickoff_at) - Date.parse(b.kickoff_at))
    .map((m) => ({ round: m.round ?? null, home_team_id: m.home_team_id, away_team_id: m.away_team_id, score: done(m) ? { home: m.home_score, away: m.away_score } : null })));

/** Mô phỏng phần còn lại của mùa mỗi khi có kết quả mới. Đầu vào không đổi thì không chạy lại. */
/** Dự báo đang hiện cũ hơn mức này mà lượt chạy vẫn không tính lại được thì báo lỗi thay vì cảnh báo. */
const STALE_AFTER = 24 * 3_600_000;

export async function forecastSeasons(deps: ForecastDeps): Promise<{ failures: string[]; warnings: string[] }> {
  const { store, provider, iterations = 10_000, backfill = false, now = new Date(), log = console.log } = deps;
  const failures: string[] = [];
  const warnings: string[] = [];

  for (const c of deps.competitions ?? MODELLED) {
    const seasonId = await store.seasonId(provider.name, c.key);
    const model = await store.primaryModel("match");
    if (seasonId === null || !model) continue; // việc khoá dự đoán đã báo hai trường hợp này
    // Cúp liên giải: bảng xếp hạng chỉ tính trận vòng phân hạng (trận có `round` là số), Index tính chung với các giải quốc nội, và chỉ khi mô hình đã được kiểm trên trận cúp.
    const cup = Boolean(c.shared_with);
    if (cup && !cupBacktest(model.backtest)) continue;
    const rulesJson = await store.rules(seasonId);
    if (rulesJson === null) continue; // chưa khai báo luật giải thì chưa mô phỏng
    if (cup && !(typeof rulesJson === "object" && !Array.isArray(rulesJson) && Array.isArray(rulesJson.slots) && rulesJson.slots.length > 0)) continue; // chưa khai báo suất (migration 0033)
    const everything = (await store.matches(seasonId)).filter((m) => m.status !== "cancelled");
    // Trận play-off hay trận quyết định của giải vô địch cũng mang tên vòng: không phải một phần của bảng.
    const all = everything.filter((m) => inTable({ round: m.round ?? null }));
    const bracket = cup && hasKnockout(rulesJson);
    // Trận đấu loại đã biết đội. Chung kết đá xong thì không còn gì để mô phỏng.
    const knockout = bracket ? everything.filter((m) => !all.includes(m)) : [];
    const champion = knockout.some((m) => m.round === "final" && done(m));
    // Câu hỏi đã chốt thì không ghi thêm xác suất: con số ghi sau khi biết kết quả sẽ làm đẹp điểm chấm.
    const open = bracket ? new Set(await store.openQuestionKinds(seasonId)) : null;
    const earlier = await store.runs(seasonId, model.id);
    const team_ids = [...new Set(all.flatMap((m) => [m.home_team_id, m.away_team_id]))];
    // Index của cúp nằm trên thang chung (bảng `shared_ratings`), không ghi vào `ratings`.
    const rated = new Set(cup ? [] : (await store.ratingDates(model.id, team_ids)).map((t) => Date.parse(t)));

    // Nguồn hỏng một lượt thì chỉ cảnh báo, lần chạy sau làm lại; lỗi khác là lỗi của mình. Nhưng dự báo đang hiện trên trang đã cũ quá một ngày
    // mà vẫn không tính lại được thì báo đỏ: người đọc có thể đang thấy con số không còn khớp kết quả mới.
    const report = (error: unknown, current: boolean): string => {
      const failure = error instanceof Error ? error.message : String(error);
      const source = error instanceof ProviderBlocked || /football-data\.org trả/.test(failure);
      const last = Math.max(...earlier.map((r) => Date.parse(r.as_of)));
      const stale = current && Number.isFinite(last) && now.getTime() - last > STALE_AFTER;
      if (source && stale) failures.push(`forecast:${c.code}: dự báo cả mùa đứng từ ${new Date(last).toISOString().slice(0, 16).replace("T", " ")} UTC, quá 24 giờ chưa tính lại được (${failure})`);
      else (source ? warnings : failures).push(`forecast:${c.code}: ${failure}`);
      return failure;
    };

    // Mỗi mốc là một cách nhìn mùa giải: trận đá từ mốc trở đi coi như chưa đá.
    // `simulated` = mốc này đã có lần mô phỏng; khi đó chỉ còn việc bù Radar Index nếu thiếu.
    const views: { as_of: string | null; matches: DbMatch[]; simulated: boolean }[] = [];
    if (backfill && !cup) {
      const have = new Set(earlier.map((r) => Date.parse(r.as_of)));
      for (const cut of weeklyCutoffs(all, now)) {
        const simulated = have.has(Date.parse(cut));
        if (simulated && rated.has(Date.parse(cut))) continue;
        views.push({ as_of: cut, simulated, matches: all.map((m) => (Date.parse(m.kickoff_at) < Date.parse(cut) ? m : { ...m, status: "scheduled", home_score: null, away_score: null })) });
      }
    }
    views.push({ as_of: null, matches: all, simulated: false });

    let past: SeasonHistory[] | null = null;
    // Sức mạnh ở cúp đến từ Index chung, nên kết quả năm giải quốc nội cũng là đầu vào: đọc trước để đưa vào mã băm.
    let shared: Awaited<ReturnType<typeof loadShared>> | null = null;
    if (cup && everything.some(done) && !champion && (bracket || everything.some((m) => !done(m)))) {
      try {
        shared = await loadShared(store, provider, c, everything);
      } catch (error) {
        report(error, true);
        continue;
      }
    }
    // Mã băm chỉ cần phần có thể đổi: kết quả mùa này, lịch còn lại, luật, phiên bản mô hình.
    const hashOf = (played: DbMatch[], left: DbMatch[]) => hashInputs({
      model: model.version, iterations, rules: rulesJson,
      played: played.map((m) => [m.id, m.home_score, m.away_score]), left: left.map((m) => m.id),
      // Đổi cách mô phỏng thì đổi mã băm, để lần đã ghi không bị coi là cùng một phép tính.
      ...(parseLeagueRules(rulesJson).tie_decider && { decider: 1 }),
      ...(bracket && { knockout: knockout.map((m) => [m.round ?? null, m.home_team_id, m.away_team_id, m.status, m.home_score, m.away_score]) }),
      ...(shared && { rated: [...shared.domestic, ...shared.cup].map((m) => [m.kickoff_at, m.home_team_id, m.away_team_id, m.home_score, m.away_score]) }),
    });
    for (const view of views) {
      const played = playedOf(view.matches);
      const left = view.matches.filter((m) => !done(m));
      if ((left.length === 0 && (!bracket || champion)) || played.length === 0) continue;
      const inputs_hash = await hashOf(played, left);
      const latest = [...earlier].sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of))[0];
      const unchanged = view.as_of === null && latest?.inputs_hash === inputs_hash;
      // Độ quan trọng chỉ tính cho hiện tại, cho các trận sắp đá. Cùng hạt giống nên tính lại cho ra đúng lần mô phỏng đã ghi.
      const watch = view.as_of !== null || cup ? [] : left
        .map((m, k) => ({ k, id: m.id, at: Date.parse(m.kickoff_at), open: m.status === "scheduled" }))
        .filter((x) => x.open && x.at > now.getTime() && x.at <= now.getTime() + STAKES_WINDOW)
        .sort((a, b) => a.at - b.at).slice(0, STAKES_MAX);
      let missing = watch;
      if (unchanged && watch.length > 0) {
        try {
          const have = new Set(await store.stakeMatches(seasonId, model.id, inputs_hash));
          missing = watch.filter((x) => !have.has(x.id));
        } catch (error) {
          warnings.push(`stakes:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
          missing = [];
        }
      }
      let needSummary = false;
      if (unchanged) {
        try {
          needSummary = !(await store.hasSummary(seasonId, model.id, inputs_hash));
        } catch (error) {
          warnings.push(`summary:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      // Index của hiện tại gắn với mốc của lần mô phỏng mới nhất: đầu vào không đổi thì Index cũng không đổi.
      // Mốc của lần mô phỏng do cơ sở dữ liệu đóng dấu, lệch vài giây so với mốc Index ghi cùng lượt, nên so có dung sai.
      const ratingAt = view.as_of ?? (unchanged ? latest!.as_of : now.toISOString());
      const needRatings = cup ? false : view.as_of === null && unchanged ? ![...rated].some((t) => t >= Date.parse(ratingAt) - 600_000) : !rated.has(Date.parse(ratingAt));
      const simulate = view.simulated ? false : !unchanged || missing.length > 0 || needSummary;
      if (!simulate && !needRatings) continue;

      const job = await store.startJob(`forecast:${c.code}`);
      let records = 0;
      let failure: string | null = null;
      try {
        const params = parseMatchModelParams(model.params);
        const rules = parseLeagueRules(rulesJson);
        let strength: Strength;
        if (cup) {
          if (!shared) throw new Error("thiếu Index chung");
          // Mốc của đội mới lấy từ dữ liệu, không lấy giờ chạy: cùng đầu vào thì cùng kết quả.
          strength = rateTogether(shared.domestic, shared.cup, params, { team_ids, as_of: played.map((m) => m.kickoff_at).sort().at(-1)! });
        } else {
          past ??= await loadPast(store, provider, c);
          strength = rateSeasons([...past, currentSeason(view.matches)], params);
        }
        const rating = (id: number) => strength.ratings.get(id) ?? (() => { throw new Error(`Chưa có Index cho đội ${id}`); })();
        if (needRatings) {
          const order = [...team_ids].sort((a, b) => rating(b).rating - rating(a).rating);
          await store.recordRatings(model.id, ratingAt, order.map((id, k) => ({ team_id: id, rating: round1(rating(id).rating), rating_sd: round1(rating(id).sd), rank_in_competition: k + 1 })));
          rated.add(Date.parse(ratingAt));
          records += team_ids.length;
        }
        if (!simulate) {
          await store.finishJob(job, { records, error: null });
          continue;
        }
        const seed = seedOf(inputs_hash);
        /** Phần đầu vào của mô phỏng phụ thuộc vào kết quả đã có. */
        const seasonInput = (strength: Strength, rating: (id: number) => { rating: number; sd: number }, played: ReturnType<typeof playedOf>, left: DbMatch[]) => ({
          team_ids, rules, rho: params.rho, iterations,
          played: played.map(({ home_team_id, away_team_id, home_score, away_score }) => ({ home_team_id, away_team_id, home_score, away_score })),
          fixtures: left.map((m) => {
            const g = expectedGoals(rating(m.home_team_id).rating, rating(m.away_team_id).rating, false, { base_home: strength.base_home, base_away: strength.base_away, per_point: params.per_point });
            return { home_team_id: m.home_team_id, away_team_id: m.away_team_id, home_goals: clamp(g.home_goals), away_goals: clamp(g.away_goals) };
          }),
          uncertainty: { sd: Object.fromEntries(team_ids.map((id) => [id, rating(id).sd])), per_point: params.per_point },
          ...(rules.tie_decider && { decider: deciderChance(strength, params) }),
        });
        const { forecast, stakes, rank_points } = simulateSeasonStakes({
          ...seasonInput(strength, rating, played, left), seed,
          ...(bracket && { knockout: createBracket({
            // Thứ hạng chỉ cố định khi vòng phân hạng xong; trước đó chưa có cặp đấu thật nào.
            known: left.length > 0 ? [] : realTies(knockout),
            rating: (id) => rating(id).rating, base_home: strength.base_home, base_away: strength.base_away, per_point: params.per_point, rho: params.rho,
            seed: parseInt(inputs_hash.slice(8, 16), 16),
          }) }),
        }, watch.map((x) => x.k));
        // Vì sao con số đổi so với tuần trước. Hỏng thì dự báo vẫn được ghi, trang chỉ thiếu phần giải thích.
        let moves: Awaited<ReturnType<typeof explainMoves>> = new Map();
        if (view.as_of === null && !unchanged && !cup) {
          try {
            const history = past!;
            moves = await explainMoves({
              matches: view.matches, earlier, now, iterations, chances: chancesOf(forecast),
              recompute: async (matches) => {
                const [was, rest] = [playedOf(matches), matches.filter((m) => !done(m))];
                const then = rateSeasons([...history, currentSeason(matches)], params);
                // Cùng đầu vào thì cùng hạt giống: tính lại mốc cũ cho ra đúng con số đã ghi lúc đó.
                return chancesOf(simulateSeason({ ...seasonInput(then, (id) => then.ratings.get(id)!, was, rest), seed: seedOf(await hashOf(was, rest)) }));
              },
            });
          } catch (error) {
            warnings.push(`moves:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        const causeOf = (kind: string, team: number, mean: number): Json => {
          const moved = moves.get(kind)?.get(team);
          const cause = { ...(kind === rules.slots[0]?.label_key && { mean_points: Math.round(mean * 10) / 10 }), ...(moved && { moved }) };
          return Object.keys(cause).length > 0 ? cause : null;
        };
        const rows: ForecastRow[] = forecast.flatMap((f) =>
          [...Object.entries(f.slots), ...STAGES.flatMap((s) => (f.stages ? [[s, f.stages[s]] as const] : []))].filter(([kind]) => !open || open.has(kind)).map(([kind, p]) => ({ kind, team_id: f.team_id, probability: round6(p), cause: causeOf(kind, f.team_id, f.mean_points) })),
        );
        if (!unchanged) {
          await store.record({ season_id: seasonId, model_version_id: model.id, seed, iterations, inputs_hash, rows, as_of: view.as_of });
          records = rows.length;
          earlier.push({ as_of: view.as_of ?? now.toISOString(), inputs_hash });
        }
        if (view.as_of === null && (!unchanged || needSummary)) {
          // Thiếu migration 0013 thì dự báo mùa vẫn được ghi; chỉ cảnh báo.
          try {
            await store.recordSummary(seasonId, model.id, inputs_hash, {
              team_ranks: forecast.map((f) => ({ team_id: f.team_id, ranks: f.ranks.map(round4) })),
              rank_points: rank_points.map((r) => ({ ...r, mean: round1(r.mean) })),
            });
            records += 1;
          } catch (error) {
            warnings.push(`summary:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        if (watch.length > 0) {
          // Thiếu migration 0011 thì dự báo mùa vẫn được ghi; chỉ cảnh báo.
          try {
            const stakeRowsOut = stakeRows(stakes, left);
            await store.recordStakes(seasonId, model.id, inputs_hash, stakeRowsOut);
            records += stakeRowsOut.length;
            log(`Độ quan trọng ${c.code}: ${watch.length} trận sắp đá`);
          } catch (error) {
            warnings.push(`stakes:${c.code}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        if (!unchanged) log(`Dự báo mùa ${c.code}${view.as_of ? ` (tính lại cho ${view.as_of.slice(0, 10)})` : ""}: ${iterations} lần mô phỏng, còn ${left.length} trận`);
      } catch (error) {
        failure = report(error, view.as_of === null);
      }
      await store.finishJob(job, { records, error: failure });
      if (failure) break;
    }
  }
  return { failures, warnings };
}
