import type { Extras, Peer } from "./fact-read.ts";
import type { Match } from "./football-view.ts";
import { percents, type Shares } from "./match-view.ts";
import { trackRecord, type Favourite } from "./scoreboard-view.ts";
import { stakeLines, stakePercent, type Stake } from "./stakes-view.ts";

/**
 * Các con số của trận mà bảng xếp hạng không cho biết: độ quan trọng, độ chuẩn của Radar AI, các trận cùng vòng.
 * Dựng lại tại mốc `at`, để bài viết hôm trước được so với đúng số của hôm đó. Hàm thuần; phần đọc CSDL ở `lib/fact-source.ts`.
 */
export type PeerInput = { match: Pick<Match, "id" | "kickoff_at">; locked_at: string; shares: Shares; gap: number | null };
export type ExtrasInput = { runs: { as_of: string; rows: Stake[] }[]; favourites: Favourite[]; peers: PeerInput[] };
const LENGTH = 2 * 3_600_000, DAY = 24 * 3_600_000;

export function extrasAt(input: ExtrasInput, match: Match, matches: readonly Match[], forecast: Shares | null, at: string): Extras {
  const now = Date.parse(at);
  // Mô phỏng chạy lại sau mỗi lượt nạp, xê dịch vài phần nghìn. Nhận cả các lần trong ngày trước lần mới nhất, miễn hai đội chưa đá thêm trận nào.
  const known = input.runs.filter((r) => Date.parse(r.as_of) <= now).sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of)), newest = known[0] ? Date.parse(known[0].as_of) : 0;
  const ours = [match.home_team_id, match.away_team_id];
  const played = Math.max(0, ...matches.filter((m) => m.id !== match.id && m.status === "finished" && (ours.includes(m.home_team_id) || ours.includes(m.away_team_id))).map((m) => Date.parse(m.kickoff_at) + LENGTH).filter((t) => t <= newest));
  const stakes = known.filter((r, i) => i === 0 || (Date.parse(r.as_of) >= newest - DAY && Date.parse(r.as_of) > played)).map((r) => ({
    iterations: r.rows[0] ? r.rows[0].n_home + r.rows[0].n_draw + r.rows[0].n_away : 0,
    cells: stakeLines(r.rows, match.home_team_id).map((l) => ({ side: l.team_id === match.home_team_id ? 0 as const : 1 as const, kind: l.kind, win: l.win === null ? null : stakePercent(l.win), draw: l.draw === null ? null : stakePercent(l.draw), lose: l.lose === null ? null : stakePercent(l.lose) })),
  }));
  // Kết quả về lần lượt sau giờ đá: nhận mọi bước trong hai ngày trước mốc.
  const past = input.favourites.filter((f) => f.at !== undefined && Date.parse(f.at) + LENGTH <= now).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!)), end = past.length ? Date.parse(past.at(-1)!.at!) : 0;
  const top = forecast && Math.max(forecast.p_home, forecast.p_draw, forecast.p_away), seen = new Map<string, { hit: number; count: number }>();
  if (top) for (let k = past.length; k > 0 && (k === past.length || Date.parse(past[k]!.at!) >= end - 2 * DAY); k -= 1) {
    const t = trackRecord(past.slice(0, k), top);
    if (t) { const hit = Math.round(t.hit_rate * 100); seen.set(`${hit}:${t.count}`, { hit, count: t.count }); }
  }
  const peers = input.peers.filter((p) => Date.parse(p.locked_at) <= now).sort((a, b) => Date.parse(a.locked_at) - Date.parse(b.locked_at) || a.match.id - b.match.id).map((p): Peer => {
    const list = [p.shares.p_home, p.shares.p_draw, p.shares.p_away], best = list.indexOf(Math.max(...list));
    return { mine: p.match.id === match.id, kickoff_at: p.match.kickoff_at, top: [...new Set([String(percents(list)[best]), String(Math.round(list[best]! * 100))])], gap: p.gap };
  });
  return { stakes, track: [...seen.values()], peers };
}
