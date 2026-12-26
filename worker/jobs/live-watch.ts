import type { CheckMatch } from "../../lib/data-checks.ts";
import type { Competition } from "./ingest-football.ts";

/**
 * Canh Worker `radar-ti-so` (tỉ số mỗi phút). Nó chạy ngầm nên có dừng cũng không ai thấy: việc nạp mỗi giờ vẫn sửa tỉ số, chỉ là chậm cả tiếng.
 * Cách canh: chụp các trận trong giờ ngay trước và ngay sau việc nạp đầy đủ. Hai bên hỏi cùng một nguồn, nên Worker còn sống thì
 * việc nạp gần như không còn gì để sửa. Nguồn báo chậm thì cả hai cùng chậm, không thành báo nhầm.
 */
export type InPlay = Pick<CheckMatch, "id" | "kickoff_at" | "status" | "home_score" | "away_score">;
export type WatchStore = { seasonId(source: string, seasonKey: string): Promise<number | null>; matches(seasonId: number): Promise<InPlay[]> };

const MINUTE = 60_000;
/** Nguồn thường báo bóng lăn sau 5 đến 15 phút; sau chừng này thì Worker phải đổi trạng thái rồi. */
const FROM = 30 * MINUTE;
/** Worker thôi theo dõi sau bốn giờ. */
const TO = 235 * MINUTE;

export const inPlay = (matches: readonly InPlay[], now: number): InPlay[] =>
  matches.filter((m) => ["scheduled", "live", "halftime"].includes(m.status) && now - Date.parse(m.kickoff_at) >= FROM && now - Date.parse(m.kickoff_at) <= TO);

export async function snapshot(store: WatchStore, source: string, competitions: readonly Competition[], now = Date.now()): Promise<InPlay[]> {
  const seasons = await Promise.all(competitions.map((c) => store.seasonId(source, c.key)));
  return inPlay((await Promise.all(seasons.filter((id) => id !== null).map((id) => store.matches(id)))).flat(), now);
}

/**
 * `before` là các trận trong giờ trước khi nạp, `after` là cùng các trận đó sau khi nạp. null = không có gì phải báo.
 * Trận còn "chưa đá" mà nguồn đã báo đang đá là bằng chứng chắc. Tỉ số khác nhau thì có thể là bàn thắng vừa vào trong phút đó,
 * nên chỉ tính khi từ hai trận trở lên và trận nào cũng khác.
 */
export function missed(before: readonly InPlay[], after: readonly InPlay[]): string | null {
  const now = new Map(after.map((m) => [m.id, m]));
  const pairs = before.flatMap((b) => { const a = now.get(b.id); return a ? [{ b, a }] : []; });
  const started = pairs.filter(({ b, a }) => b.status === "scheduled" && ["live", "halftime", "finished"].includes(a.status));
  const scores = pairs.filter(({ b, a }) => b.home_score !== a.home_score || b.away_score !== a.away_score);
  const bad = started.length > 0 ? started : pairs.length >= 2 && scores.length === pairs.length ? scores : [];
  if (bad.length === 0) return null;
  return `Tỉ số trực tiếp: Worker radar-ti-so bỏ lỡ ${bad.length}/${pairs.length} trận trong giờ (trận ${bad.map(({ b }) => b.id).join(", ")}). Việc nạp mỗi giờ đã sửa số, nhưng Worker có thể đã dừng: chạy lại workflow "Đặt Worker tỉ số".`;
}
