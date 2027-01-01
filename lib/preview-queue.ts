import { clashOf, type Clash } from "./board.ts";
import { standings, type Match, type Team } from "./football-view.ts";
import { isEven } from "./home-text.ts";
import { LEAGUES } from "./leagues.ts";

/** Mỗi lượt soạn tối đa chừng này trận (anh Lucas chọn 01/01/2027). */
export const PREVIEW_PICKS = 10;

type Cell = Pick<Match, "id" | "round" | "kickoff_at" | "home_team_id" | "away_team_id" | "home_score" | "away_score"> & { status: string };
/** Lý do một trận chưa đá được trang chủ xếp vào "Đáng xem"; cùng điều kiện với `worthWatching`. `season`: mọi trận của mùa, kể cả chưa đá. */
export function watchReason(m: Pick<Cell, "home_team_id" | "away_team_id">, season: readonly Cell[], p: [number, number, number] | null): Clash | "even" | null {
  const ids = [...new Set(season.flatMap((x) => [x.home_team_id, x.away_team_id]))];
  const table = new Map(standings(ids.map((id) => ({ id }) as Team), season as unknown as Match[]).map((r) => [r.team_id, r]));
  return clashOf(table.get(m.home_team_id), table.get(m.away_team_id), ids.length) ?? (isEven({ p }) ? "even" : null);
}

type Item = { league: string; kickoff_at: string; radar_ai: boolean; important: boolean; watch: string | null };
const order = (key: string) => LEAGUES.findIndex((l) => l.key === key);
/** 0: vừa đáng xem vừa có đội lớn; 1: một trong hai; 2: còn lại. */
const tier = (q: Item) => (q.watch && q.important ? 0 : q.watch || q.important ? 1 : 2);
/** Trận đã khoá dự đoán đứng trước, rồi tới trận đáng xem và trận của đội lớn, rồi theo ngày đá và thứ tự giải. `pick`: các trận nên viết ở lượt này. */
export function rankPreviews<T extends Item>(queue: readonly T[], limit = PREVIEW_PICKS): (T & { pick: boolean })[] {
  return [...queue]
    .sort((a, b) => Number(b.radar_ai) - Number(a.radar_ai) || tier(a) - tier(b) || a.kickoff_at.slice(0, 10).localeCompare(b.kickoff_at.slice(0, 10)) || order(a.league) - order(b.league) || a.kickoff_at.localeCompare(b.kickoff_at))
    .map((q, i) => ({ ...q, pick: q.radar_ai && i < limit }));
}
