import type { Json } from "../../packages/engine/core/result.ts";
import { fedMarketProbabilities } from "../../packages/engine/finance/fed-market.ts";
import { fedMeetingProbabilities, type FedMove, type FedProbabilities } from "../../packages/engine/finance/fed-meeting.ts";

/** Một cuộc họp định kỳ: ngày cuối, cận trên lãi suất mục tiêu sau đó (rỗng khi chưa có), câu hỏi đã mở cho nó. */
export type FedMeeting = { meeting: string; upper: number | null; question_id: number | null; /** Lợi suất trái phiếu 6 tháng ngay sau cuộc họp. */ bill_yield: number | null };
export type NewFedQuestion = {
  meeting: string; slug_vi: string; slug_en: string; title_vi: string; title_en: string; rule_vi: string; rule_en: string;
  model_version_id: number; uses_yield: boolean; rows: { move: FedMove; p: number; baseline: number }[];
};
/** Những gì việc này cần ở cơ sở dữ liệu. Luật mở, chốt và chấm nằm trong các hàm của migration 0055 và 0057. */
export type FedStore = {
  primaryModel(engine: string): Promise<{ id: number; params: Json } | null>;
  /** Ghi mức sau các cuộc họp đã qua và đóng câu hỏi của chúng; trả số cuộc vừa ghi. */
  settle(): Promise<number>;
  /** Điền lợi suất cho các cuộc họp đã có kết quả; trả số cuộc vừa điền. */
  recordYields(): Promise<number>;
  /** Cũ trước, mới sau. */
  meetings(): Promise<FedMeeting[]>;
  /** Cận trên lãi suất mục tiêu mới nhất mà Fed New York công bố. */
  latestTarget(): Promise<{ period: string; value: number } | null>;
  open(question: NewFedQuestion): Promise<number | null>;
};

/** Lịch còn ít hơn chừng này cuộc thì nhắc bổ sung; Fed công bố lịch trước hơn một năm. */
const FEW_LEFT = 3;

/** Kết quả từng cuộc họp: mức sau cuộc này so với mức sau cuộc trước. */
export const movesOf = (uppers: number[]): FedMove[] => uppers.slice(1).map((u, i) => Math.sign(u - uppers[i]!) as FedMove);

/** Mốc so sánh khi chấm: người chỉ nói lại tần suất giảm, giữ, tăng đã thấy. Cộng một cuộc họp giả chia đều để không bao giờ nói 0%. */
export function pastShare(moves: FedMove[]): FedProbabilities {
  const share = (m: FedMove) => (moves.filter((x) => x === m).length + 1 / 3) / (moves.length + 1);
  return { cut: share(-1), hold: share(0), hike: share(1) };
}

/** Sáu chữ số, mỗi khả năng ít nhất 0,1%, cộng lại đúng bằng 1. */
export function settled(p: FedProbabilities): FedProbabilities {
  const micro = [p.cut, p.hold, p.hike].map((v) => Math.max(1000, Math.round(v * 1e6)));
  micro[micro.indexOf(Math.max(...micro))]! += 1e6 - micro.reduce((a, b) => a + b, 0);
  return { cut: micro[0]! / 1e6, hold: micro[1]! / 1e6, hike: micro[2]! / 1e6 };
}

function settings(params: Json): { decay: number; ridge: number; uses_yield: boolean } {
  const p = params as { decay?: unknown; ridge?: unknown; yield?: unknown } | null;
  if (typeof p?.decay !== "number" || typeof p.ridge !== "number") throw new Error("Phiên bản engine cuộc họp Fed thiếu cấu hình");
  if (p.yield !== undefined && p.yield !== "6m") throw new Error("Phiên bản engine cuộc họp Fed khai lợi suất lạ");
  return { decay: p.decay, ridge: p.ridge, uses_yield: p.yield === "6m" };
}

/** Chốt cuộc họp đã qua rồi mở câu cho cuộc kế tiếp. Mỗi câu chỉ khoá một lần. */
export async function runFedMeetings(deps: { store: FedStore; now?: () => number; log?: (line: string) => void }): Promise<void> {
  const { store, now = Date.now, log = console.log } = deps;
  const closed = await store.settle();
  if (closed > 0) log(`Cuộc họp Fed: ghi kết quả ${closed} cuộc`);
  await store.recordYields();
  const meetings = await store.meetings();
  const ahead = meetings.filter((m) => m.upper === null);
  if (ahead.length < FEW_LEFT) log(`::warning::Lịch họp Fed chỉ còn ${ahead.length} cuộc: bổ sung vào bảng fed_meetings từ trang lịch của Fed`);
  const next = ahead[0];
  if (!next) return;
  if (next.question_id !== null) return log(`Cuộc họp Fed ${next.meeting}: đã khoá, chờ kết quả`);
  if (now() >= Date.parse(next.meeting)) return log(`Cuộc họp Fed ${next.meeting}: đã tới ngày họp mà chưa có câu hỏi, không mở nữa`);
  const model = await store.primaryModel("fed_meeting");
  if (!model) return log("Cuộc họp Fed: chưa đăng ký phiên bản engine, bỏ qua");
  const uppers = meetings.flatMap((m) => (m.upper === null ? [] : [m.upper]));
  const before = uppers.at(-1);
  const latest = await store.latestTarget();
  if (before === undefined || !latest) return log("Cuộc họp Fed: chưa có mức mục tiêu, bỏ qua");
  // Fed đổi lãi suất ngoài lịch trước khi kịp khoá: một phần kết quả đã lộ, không mở câu này.
  if (latest.value !== before) return log(`::warning::Cuộc họp Fed ${next.meeting}: mức ngày ${latest.period} là ${latest.value}, khác ${before} sau cuộc họp trước; không mở câu hỏi`);

  const moves = movesOf(uppers);
  const { uses_yield, ...params } = settings(model.params);
  // Khoảng cách lợi suất đi cùng từng quyết định; cuộc đầu tiên không có quyết định để so nên bỏ.
  const gaps = meetings.filter((m) => m.upper !== null).slice(1).map((m) => (m.bill_yield === null ? null : m.bill_yield - m.upper!));
  if (uses_yield && gaps.some((g) => g === null)) return log(`::warning::Cuộc họp Fed ${next.meeting}: chưa có lợi suất sau cuộc họp trước, chờ lượt nạp sau`);
  const own = settled(uses_yield ? fedMarketProbabilities(moves, gaps as number[], params) : fedMeetingProbabilities(moves, params));
  const base = settled(pastShare(moves));
  const [y, m, d] = next.meeting.split("-");
  const vi = `${d}/${m}/${y}`;
  const en = new Date(next.meeting).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const id = await store.open({
    meeting: next.meeting, slug_vi: `fed-${next.meeting}`, slug_en: `fed-${next.meeting}`,
    title_vi: `Fed sẽ giảm, giữ hay tăng lãi suất ở cuộc họp ngày ${vi}?`, title_en: `Will the Fed cut, hold or raise rates at its ${en} meeting?`,
    rule_vi: `So cận trên của khung lãi suất mục tiêu sau cuộc họp với mức sau cuộc họp định kỳ trước, theo số Fed New York công bố cho ngày đầu tiên có số sau ngày ${vi}. Thấp hơn là giảm, bằng là giữ, cao hơn là tăng. Nếu Fed đổi lãi suất ngoài lịch trước ngày họp, thay đổi đó cũng được tính. Nếu cuộc họp bị huỷ hay dời, câu hỏi vẫn chốt theo ngày này.`,
    rule_en: `We compare the upper limit of the target range after the meeting with the level after the previous scheduled meeting, using the New York Fed's figure for the first day it publishes after ${en}. Lower is a cut, equal is a hold, higher is a rise. An unscheduled move before the meeting counts too. If the meeting is cancelled or moved, the question is still settled on this date.`,
    model_version_id: model.id, uses_yield,
    rows: [{ move: -1, p: own.cut, baseline: base.cut }, { move: 0, p: own.hold, baseline: base.hold }, { move: 1, p: own.hike, baseline: base.hike }],
  });
  log(id === null ? `Câu hỏi cho cuộc họp Fed ${next.meeting} đã có` : `Mở câu hỏi ${id} cho cuộc họp Fed ${next.meeting}`);
}
