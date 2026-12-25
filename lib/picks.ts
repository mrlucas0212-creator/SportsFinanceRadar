import type { Locale } from "./i18n.ts";
import type { Outcome } from "./match-view.ts";

/**
 * "Bạn đoán": lựa chọn thắng–hoà–thua của người đọc cho từng trận, chỉ lưu trên máy của họ (localStorage), không gửi về máy chủ.
 * Không có tiền, không có điểm thưởng: chỉ để so tỉ lệ đoán trúng của mình với mô hình.
 */
export const PICKS_KEY = "lucas-sport:picks";
export const PICKS_EVENT = "lucas-sport:picks";
const MAX = 400; // giữ nhiều nhất ngần này trận, bỏ trận cũ nhất

export type Pick = { pick: Outcome; at: string; outcome?: Outcome; model?: Outcome | null };
export type Picks = Record<string, Pick>;

const isOutcome = (v: unknown): v is Outcome => v === "home" || v === "draw" || v === "away";

/** Đọc chuỗi đã lưu. Hỏng hoặc sai dạng thì coi như chưa có gì; dòng sai bị bỏ. */
export function parsePicks(raw: string | null): Picks {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
    const out: Picks = {};
    for (const [id, v] of Object.entries(data as Record<string, { pick?: unknown; at?: unknown; outcome?: unknown; model?: unknown }>)) {
      if (!/^\d+$/.test(id) || !isOutcome(v?.pick) || typeof v.at !== "string") continue;
      out[id] = { pick: v.pick, at: v.at, ...(isOutcome(v.outcome) ? { outcome: v.outcome, model: isOutcome(v.model) ? v.model : null } : {}) };
    }
    return out;
  } catch {
    return {};
  }
}

/** Ghi lựa chọn cho một trận. Sau giờ bóng lăn thì không nhận nữa: trả nguyên trạng. */
export function setPick(picks: Picks, matchId: number, pick: Outcome, now: number, kickoff: number): Picks {
  if (now >= kickoff) return picks;
  const next: Picks = { ...picks, [String(matchId)]: { pick, at: new Date(now).toISOString() } };
  const ids = Object.keys(next).sort((a, b) => next[a]!.at.localeCompare(next[b]!.at));
  for (const id of ids.slice(0, Math.max(0, ids.length - MAX))) delete next[id];
  return next;
}

/** Ghi kết quả và lựa chọn của mô hình vào trận đã đoán, một lần. Trận chưa đoán thì không đổi gì. */
export function settle(picks: Picks, matchId: number, outcome: Outcome, model: Outcome | null): Picks {
  const mine = picks[matchId];
  if (!mine || mine.outcome) return picks;
  return { ...picks, [matchId]: { ...mine, outcome, model } };
}

/** Thành tích trên các trận đã có kết quả: số trận, số lần mình trúng, và trên những trận có mô hình thì mô hình trúng mấy lần. */
export function record(picks: Picks): { settled: number; right: number; with_model: number; model_right: number; mine_with_model: number } {
  const done = Object.values(picks).filter((p) => p.outcome);
  const both = done.filter((p) => p.model);
  return {
    settled: done.length, right: done.filter((p) => p.pick === p.outcome).length,
    with_model: both.length, model_right: both.filter((p) => p.model === p.outcome).length, mine_with_model: both.filter((p) => p.pick === p.outcome).length,
  };
}

/** Kết quả mô hình cho xác suất cao nhất. Hoà nhau thì null: không gán cho mô hình một lựa chọn nó không đưa ra. */
export function modelPick(p: { p_home: number; p_draw: number; p_away: number } | null): Outcome | null {
  if (!p) return null;
  const all: [Outcome, number][] = [["home", p.p_home], ["draw", p.p_draw], ["away", p.p_away]];
  const top = Math.max(...all.map(([, v]) => v));
  const best = all.filter(([, v]) => v === top);
  return best.length === 1 ? best[0]![0] : null;
}

export const picksText = (locale: Locale) =>
  locale === "vi"
    ? {
        title: "Bạn đoán",
        ask: "Bạn nghĩ trận này kết thúc thế nào?",
        draw: "Hoà",
        win: (team: string) => `${team} thắng`,
        chosen: (label: string) => `Bạn đã chọn: ${label}. Đổi được cho tới giờ bóng lăn.`,
        locked: (label: string) => `Bạn đã chọn: ${label}. Trận đã bắt đầu nên không đổi được nữa.`,
        missed: "Trận đã bắt đầu, bạn chưa chọn.",
        right: (label: string) => `Bạn chọn ${label}: trúng.`,
        wrong: (label: string, actual: string) => `Bạn chọn ${label}; kết quả là ${actual}.`,
        record: (right: number, n: number) => `Thành tích của bạn: trúng ${right}/${n} trận đã có kết quả.`,
        versus: (mine: number, model: number, n: number) => `Trên ${n} trận có dự đoán của Radar AI: bạn trúng ${mine}, Radar AI trúng ${model} (tính kết quả Radar AI cho xác suất cao nhất).`,
        note: "Lựa chọn chỉ lưu trên máy này, không gửi đi đâu và không có tiền hay phần thưởng. Xoá dữ liệu trình duyệt thì mất.",
      }
    : {
        title: "Your call",
        ask: "How do you think this match ends?",
        draw: "Draw",
        win: (team: string) => `${team} win`,
        chosen: (label: string) => `Your pick: ${label}. You can change it until kick-off.`,
        locked: (label: string) => `Your pick: ${label}. The match has started, so it can no longer change.`,
        missed: "The match has started and you did not pick.",
        right: (label: string) => `You picked ${label}: correct.`,
        wrong: (label: string, actual: string) => `You picked ${label}; the result was ${actual}.`,
        record: (right: number, n: number) => `Your record: ${right} right out of ${n} settled ${n === 1 ? "match" : "matches"}.`,
        versus: (mine: number, model: number, n: number) => `Across ${n} ${n === 1 ? "match" : "matches"} with a Radar AI prediction: you got ${mine} right, Radar AI ${model} (taking Radar AI's most likely result).`,
        note: "Picks are stored on this device only. Nothing is sent anywhere and there is no money or prize. Clearing browser data removes them.",
      };
