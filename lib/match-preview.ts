import type { Locale } from "./i18n.ts";
import { storyParts, type Part, type StoryFacts } from "./match-story.ts";

/**
 * Nhận định trước trận, tự có cho mọi trận khi còn dưới 96 giờ: các câu ghép từ số trên trang, xếp thành vài đoạn có đầu đề.
 * Không AI, không ý kiến. Dựng lại sau mỗi lượt nạp, nên đi theo kết quả mới nhất; khi dự đoán khoá (khoảng 96 giờ) thì đoạn Radar AI tự có số.
 */
export const PREVIEW_HOURS = 96;
/** Vẫn giữ khi trận đang đá; có kết quả thì đoạn tóm tắt sau trận thay chỗ. Trang dựng lại sau mỗi lượt nạp nên không cần tính ở trình duyệt. */
export const previewTime = (match: { kickoff_at: string; kickoff_confirmed: boolean; status: string }, now = Date.now()) =>
  match.kickoff_confirmed && ["scheduled", "live", "halftime"].includes(match.status) && Date.parse(match.kickoff_at) - now <= PREVIEW_HOURS * 3_600_000;

export type PreviewExtras = {
  /** Câu về lịch thi đấu, chuỗi trận và may rủi, đã viết sẵn cho trang trận. */
  schedule: string[]; runs: string[]; luck: string[];
  /** Radar AI còn sẽ khoá dự đoán cho trận này. Giải chỉ có số liệu thì không hứa con số nào. */
  pending: boolean;
};
export type PreviewBlock = { title: string; lines: string[] };

const WORDS = {
  vi: {
    title: "Nhận định trước trận", jump: "Nhận định", state: "Hai đội đang ở đâu", clash: "Điểm quyết định", radar: "Radar AI nói gì", why: "Vì sao trận này đáng xem",
    pending: "Radar AI khoá dự đoán khi còn khoảng 96 giờ tới giờ bóng lăn; phần này sẽ tự có con số lúc đó.",
    missing: "Chưa tính tới chấn thương, thẻ phạt và đội hình ra sân.",
    note: "Tự ghép từ các con số trên trang và cập nhật theo kết quả mới. Không phải lời khuyên đặt cược.",
  },
  en: {
    title: "Match preview", jump: "Preview", state: "Where the teams stand", clash: "What could decide it", radar: "What Radar AI says", why: "Why it matters",
    pending: "Radar AI locks its forecast about 96 hours before kick-off; the numbers will appear here then.",
    missing: "Injuries, suspensions and line-ups are not taken into account.",
    note: "Assembled automatically from the figures on this page and updated as new results come in. Not betting advice.",
  },
} as const;
export const previewWords = (locale: Locale) => WORDS[locale];

/** Rỗng khi có quá ít điều để nói (đầu mùa): khi đó trang giữ đoạn tóm tắt ngắn. */
export function matchPreview(locale: Locale, facts: StoryFacts, extra: PreviewExtras): PreviewBlock[] {
  if (facts.result) return [];
  const w = WORDS[locale], parts = storyParts(locale, facts);
  const take = (...kinds: Part["kind"][]) => kinds.flatMap((k) => parts.filter((p) => p.kind === k).map((p) => p.text));
  const blocks: PreviewBlock[] = [
    { title: w.state, lines: [...take("standing", "form"), ...extra.runs.slice(0, 2)] },
    { title: w.clash, lines: [...take("matchup"), ...extra.schedule.slice(0, 2), ...take("past")] },
    { title: w.radar, lines: facts.forecast ? [...take("forecast", "score"), ...extra.luck.slice(0, 1), w.missing] : extra.pending ? [w.pending] : [] },
    { title: w.why, lines: take("stake") },
  ].filter((b) => b.lines.length > 0);
  const told = blocks.filter((b) => b.title !== w.radar).flatMap((b) => b.lines).length;
  return told >= 3 ? blocks : [];
}
