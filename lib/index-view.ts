import type { Locale } from "./i18n.ts";

export const INDEX_PATH = (locale: Locale) => `/${locale}/radar-index`;

export type SharedPoint = { team_id: number; rating: number; sd: number; rank: number };
export type SharedIndex = { as_of: string; rows: SharedPoint[]; /** Lần chụp cũ để so; null khi chưa có lần nào đủ xa. */ before: { as_of: string; ratings: Map<number, number> } | null };

/** Khoảng 90% quanh điểm Index, theo độ bất định của mô hình. */
const Z90 = 1.645;
/** Độ bất định từ mức này trở lên thì ghi "ước lượng": đội có quá ít trận trong lịch sử chung (thường là đội ngoài năm giải). */
export const ESTIMATE_SD = 60;

export type IndexRow = SharedPoint & { low: number; high: number; estimate: boolean; /** Đổi so với lần chụp cũ; null khi đội chưa có ở lần đó. */ change: number | null; league: string | null };

/** `leagueOf`: giải quốc nội của đội trong năm giải; đội chỉ dự cúp thì null. */
export function indexRows(index: SharedIndex, leagueOf: (teamId: number) => string | null): IndexRow[] {
  return [...index.rows].sort((a, b) => a.rank - b.rank).map((r) => {
    const old = index.before?.ratings.get(r.team_id);
    return { ...r, low: Math.round(r.rating - Z90 * r.sd), high: Math.round(r.rating + Z90 * r.sd), estimate: r.sd >= ESTIMATE_SD, change: old === undefined ? null : Math.round(r.rating - old), league: leagueOf(r.team_id) };
  });
}

export type LeagueStrength = { league: string | null; teams: number; mean: number; best: IndexRow; /** Trung bình của nửa trên, để giải nhiều đội yếu không bị kéo xuống khi so nhóm đầu. */ top_half: number };

/** Sức mạnh từng giải: trung bình Index của các đội đang đá giải đó, xếp từ cao xuống. Nhóm `null` (đội chỉ dự cúp) luôn đứng cuối vì không phải một giải. */
export function leagueStrengths(rows: IndexRow[]): LeagueStrength[] {
  const groups = new Map<string | null, IndexRow[]>();
  for (const r of rows) groups.set(r.league, [...(groups.get(r.league) ?? []), r]);
  const mean = (xs: IndexRow[]) => Math.round(xs.reduce((s, r) => s + r.rating, 0) / xs.length);
  return [...groups].map(([league, xs]) => {
    const sorted = [...xs].sort((a, b) => b.rating - a.rating);
    return { league, teams: xs.length, mean: mean(xs), best: sorted[0]!, top_half: mean(sorted.slice(0, Math.ceil(sorted.length / 2))) };
  }).sort((a, b) => Number(a.league === null) - Number(b.league === null) || b.mean - a.mean);
}

/** Thang chung cho dải bất định của mọi dòng: vị trí 0–100 của một điểm Index. */
export function scaleOf(rows: IndexRow[]): (rating: number) => number {
  const min = Math.min(...rows.map((r) => r.low));
  const max = Math.max(...rows.map((r) => r.high));
  return (rating) => (max === min ? 50 : Math.round(((rating - min) / (max - min)) * 1000) / 10);
}
