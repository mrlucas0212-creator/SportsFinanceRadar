import { baseline, lines, movers, MOVERS_SHOWN, type Moved } from "../../lib/question-view.ts";
import type { DbMatch } from "./predict-matches.ts";

/** Xác suất theo loại câu hỏi rồi theo đội. */
export type Chances = Map<string, Map<number, number>>;

const DAYS = 7;
/** Trận thường xong trong hai giờ. Trận còn đang đá ở mốc cũ thì lần mô phỏng cũ chưa biết kết quả. */
const MATCH_LENGTH = 2 * 3_600_000;
const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

export const unplay = (m: DbMatch): DbMatch => ({ ...m, status: "scheduled", home_score: null, away_score: null });

/**
 * Vì sao xác suất đổi so với lần mô phỏng cách đây khoảng bảy ngày.
 *
 * Với mỗi đội đổi đáng kể, coi các trận trong khoảng đó là hai nhóm: trận của đội và trận của các đội khác. Tính lại mùa giải khi chưa có nhóm nào,
 * khi chỉ có một trong hai, và khi có cả hai (con số hiện tại). Phần của mỗi nhóm là trung bình mức nó làm đổi con số khi thêm vào trước và khi thêm vào sau,
 * nên hai phần cộng lại đúng bằng cả thay đổi và không phụ thuộc thứ tự.
 */
export async function explainMoves(input: {
  matches: DbMatch[];
  /** Mốc của các lần mô phỏng đã ghi, chưa gồm lần đang tính. */
  earlier: { as_of: string }[];
  now: Date;
  iterations: number;
  chances: Chances;
  /** Tính lại với một danh sách trận khác. */
  recompute: (matches: DbMatch[]) => Promise<Chances>;
}): Promise<Map<string, Map<number, Moved>>> {
  const { matches, earlier, now, iterations, chances, recompute } = input;
  const out = new Map<string, Map<number, Moved>>();
  const before = baseline([...earlier, { as_of: now.toISOString() }].map((r, id) => ({ id, as_of: r.as_of, iterations })), DAYS);
  if (!before) return out;
  const fresh = new Set(matches.filter((m) => m.status === "finished" && Date.parse(m.kickoff_at) + MATCH_LENGTH > Date.parse(before.as_of)).map((m) => m.id));
  // Đầu mùa chưa có trận nào trước mốc thì không có gì để so.
  if (fresh.size === 0 || !matches.some((m) => m.status === "finished" && !fresh.has(m.id))) return out;
  const without = (drop: (m: DbMatch) => boolean) => recompute(matches.map((m) => (fresh.has(m.id) && drop(m) ? unplay(m) : m)));
  const start = await without(() => true);

  const moved = [...chances].flatMap(([kind, list]) => movers(lines(list, start.get(kind) ?? null), MOVERS_SHOWN, iterations).map((l) => ({ kind, team: l.team_id, change: l.change })));
  for (const team of new Set(moved.map((m) => m.team))) {
    const isOwn = (m: DbMatch) => m.home_team_id === team || m.away_team_id === team;
    const onlyOwn = await without((m) => !isOwn(m));
    const onlyOthers = await without(isOwn);
    for (const { kind, change } of moved.filter((m) => m.team === team)) {
      const at = (c: Chances) => c.get(kind)!.get(team)!;
      const own = (at(onlyOwn) - at(start) + at(chances) - at(onlyOthers)) / 2;
      if (!out.has(kind)) out.set(kind, new Map());
      out.get(kind)!.set(team, { since: before.as_of, own: round4(own), others: round4(change - own) });
    }
  }
  return out;
}
