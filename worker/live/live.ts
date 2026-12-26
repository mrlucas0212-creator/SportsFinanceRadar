import type { NormalizedMatch } from "../ingest/types.ts";

/**
 * Mỗi phút một lượt: có trận trong giờ thì hỏi nguồn đúng một lần, rồi gửi trạng thái và tỉ số vào cơ sở dữ liệu.
 * Không có trận thì dừng sau một câu hỏi nhỏ, không đụng tới nguồn. Chấm điểm, bảng xếp hạng và dự báo vẫn do việc nạp đầy đủ mỗi giờ lo.
 */
export type LiveRow = { key: string; status: "live" | "halftime" | "finished"; home: number; away: number };
export type LiveDeps = {
  /** Số trận chưa xong có giờ bóng lăn trong khoảng này. */
  due(from: string, to: string): Promise<number>;
  /** Từ ngày `from` tới trước ngày `to`. */
  matches(from: string, to: string): Promise<{ data: NormalizedMatch[] }>;
  /** Trả số trận có thay đổi. */
  send(rows: LiveRow[]): Promise<number>;
  now?: () => number;
};
export type LiveRun = { due: number; asked: boolean; sent: number; changed: number };

const MINUTE = 60_000;
/** Trong giới hạn sáu tiếng mà `live_update` chấp nhận. */
const BACK = 240 * MINUTE;
const AHEAD = 2 * MINUTE;
const DAY = 1440 * MINUTE;
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Khoảng ngày UTC cần hỏi; ngày cuối không được tính nên lấy thêm một ngày. */
export const daysToAsk = (now: number): [from: string, to: string] => [day(now - BACK), day(now + AHEAD + DAY)];

/** Trận có hiệp phụ thì để việc nạp đầy đủ ghi kết quả cuối: việc chấm cần tỉ số sau 90 phút, thứ khoá hẹp này không gửi được. */
export const liveRows = (matches: readonly NormalizedMatch[], now: number): LiveRow[] => matches.flatMap((m) => {
  const t = Date.parse(m.kickoff_at);
  if (!m.score || t < now - BACK || t > now + AHEAD) return [];
  if (m.status !== "live" && m.status !== "halftime" && m.status !== "finished") return [];
  if (m.status === "finished" && (m.score_90?.home !== m.score.home || m.score_90.away !== m.score.away)) return [];
  return [{ key: m.provider_key, status: m.status, home: m.score.home, away: m.score.away }];
});

export async function runLive({ due, matches, send, now = Date.now }: LiveDeps): Promise<LiveRun> {
  const t = now();
  const waiting = await due(new Date(t - BACK).toISOString(), new Date(t + AHEAD).toISOString());
  if (waiting === 0) return { due: 0, asked: false, sent: 0, changed: 0 };
  const rows = liveRows((await matches(...daysToAsk(t))).data, t);
  return { due: waiting, asked: true, sent: rows.length, changed: rows.length > 0 ? await send(rows) : 0 };
}
