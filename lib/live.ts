import { parseMoment, type Moment } from "./timeline.ts";

/**
 * Tỉ số đang đá. Trang vẫn dựng sẵn; riêng ô tỉ số của trận đang trong giờ thì trình duyệt hỏi `/truc-tiep.json` mỗi nửa phút.
 * Ngoài giờ có trận, hoặc khi thẻ trình duyệt bị ẩn, thì không hỏi gì. Hàm thuần, dùng chung cho máy chủ và trình duyệt.
 */
export type LiveStatus = "scheduled" | "live" | "halftime" | "finished" | "postponed" | "cancelled";
export type LiveMatch = { id: number; status: LiveStatus; score: [number, number] | null; /** Các lần tỉ số đổi, cũ trước; trận chưa có mốc nào thì bỏ trống. */ moments?: Moment[]; /** Phút thi đấu theo nguồn nhanh và lúc nghe được. */ clock?: { m: number; at: string }; /** Người ghi bàn và thẻ đỏ, đã khớp với tỉ số. */ key?: KeyEvent[] };
/** `s`: 0 chủ nhà, 1 khách (bàn phản lưới tính cho đội được hưởng). `n`: tên ngắn; null khi nguồn chưa cho tên. */
export type KeyEvent = { s: 0 | 1; t: "goal" | "penalty" | "own" | "red"; n: string | null; m: string };
export type LivePayload = { at: string; matches: LiveMatch[] };

export const LIVE_PATH = "/truc-tiep.json";
/** Máy chủ biên giữ câu trả lời chừng này giây: bao nhiêu người xem thì mỗi trung tâm dữ liệu cũng chỉ hỏi cơ sở dữ liệu ba lần một phút. */
export const LIVE_TTL = 20;
/**
 * Một người mở trang suốt trận tốn khoảng 240 lượt gọi; hạn của gói miễn phí là 100.000 lượt mỗi ngày cho cả trang, tức khoảng 400 người xem trọn một trận mỗi ngày.
 * Tới gần mức đó thì trả về 60 giây hoặc nâng gói. Dày hơn nửa phút không có ích: máy chủ biên giữ câu trả lời LIVE_TTL giây và nguồn nhanh nhất cũng chỉ được hỏi nửa phút một lần.
 */
export const POLL_MS = 30_000;
const MINUTE = 60_000;
/** Trận kéo dài nhất: hai hiệp, hiệp phụ, luân lưu, cộng chờ nguồn báo kết quả. */
const LENGTH = 240 * MINUTE;
const EARLY = 2 * MINUTE;
/** Quá khung giờ trận mà bản dựng sẵn chưa có kết quả thì hỏi lại một lần, trong chừng này: nguồn chính có ngày báo hết trận chậm nhiều giờ (01/01/2027). */
const LATE = 24 * 60 * MINUTE;

/** Trận này lúc này có thể đang đá không. Nguồn chốt giờ muộn ở vài giải, nên trận chưa chốt vẫn theo dõi nếu đã có giờ cụ thể; 00:00 UTC là giờ tạm, bỏ qua. */
export const inPlayWindow = (kickoff: string, now: number, confirmed = true): boolean => (confirmed || !/T00:00(:00)?/.test(kickoff)) && now >= Date.parse(kickoff) - EARLY && now <= Date.parse(kickoff) + LENGTH;
/** Trận đã qua khung giờ nhưng còn đáng hỏi lại một lần. */
export const lateWindow = (kickoff: string, now: number): boolean => now > Date.parse(kickoff) + LENGTH && now <= Date.parse(kickoff) + LATE;
export const lateRange = (now: number) => ({ from: new Date(now - LATE).toISOString(), to: new Date(now - LENGTH).toISOString() });
export const liveRange = (now: number) => ({ from: new Date(now - LENGTH).toISOString(), to: new Date(now + EARLY).toISOString() });

/** Nguồn nhanh báo hết trận phải giữ được chừng này rồi mới tin: nó có lúc trả bản cũ vài giây. */
const SETTLED = 40_000;
/** Trạng thái để hiện. Nguồn chính có ngày báo hết trận chậm cả giờ; lúc đó trang theo nguồn nhanh, còn kết quả chính thức và việc chấm vẫn chờ nguồn chính. */
export const shownStatus = (status: LiveStatus, endedAt: string | null | undefined, now: number): LiveStatus =>
  (status === "live" || status === "halftime") && endedAt && now - Date.parse(endedAt) >= SETTLED ? "finished" : status;

const KEYS: readonly string[] = ["goal", "penalty", "own", "red"];
const STATUSES: readonly string[] = ["scheduled", "live", "halftime", "finished", "postponed", "cancelled"];
/** Đọc câu trả lời; sai dạng thì trả null để trang giữ số đang có. */
export function parseLive(x: unknown): LivePayload | null {
  const p = x as Partial<LivePayload> | null;
  if (!p || typeof p.at !== "string" || !Array.isArray(p.matches)) return null;
  const goal = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0;
  const isKey = (e: KeyEvent | null) => Boolean(e) && (e!.s === 0 || e!.s === 1) && KEYS.includes(e!.t) && typeof e!.m === "string" && (e!.n === null || typeof e!.n === "string");
  const matches = p.matches.filter((m) => m && Number.isInteger(m.id) && STATUSES.includes(m.status) && (m.score === null || (Array.isArray(m.score) && m.score.length === 2 && m.score.every(goal))));
  // Phần thêm sai dạng thì bỏ riêng phần đó, tỉ số vẫn dùng được.
  return { at: p.at, matches: matches.map(({ clock, key, moments, ...m }) => ({
    ...m, ...(moments !== undefined && { moments: Array.isArray(moments) ? moments.flatMap((x) => parseMoment(x) ?? []) : [] }),
    ...(goal(clock?.m) && Number.isFinite(Date.parse(clock!.at)) && { clock: clock! }), ...(Array.isArray(key) && { key: key.filter(isKey) }),
  })) };
}

export type LiveView = { kind: "playing" | "break" | "done"; score: [number, number] | null };
/** Điều cần hiện khác với bản dựng sẵn; null = giữ nguyên bản dựng sẵn. */
export function liveView(m: LiveMatch | undefined): LiveView | null {
  if (!m) return null;
  if (m.status === "finished") return m.score ? { kind: "done", score: m.score } : null;
  if (m.status === "halftime") return { kind: "break", score: m.score };
  return m.status === "live" ? { kind: "playing", score: m.score } : null;
}

export const LIVE_TEXT = {
  vi: { playing: "Đang đá", break: "Nghỉ giữa hiệp", done: "Kết thúc", said: (h: number, a: number) => `Tỉ số ${h}–${a}` },
  en: { playing: "In play", break: "Half-time", done: "Full time", said: (h: number, a: number) => `Score ${h}–${a}` },
} as const;
