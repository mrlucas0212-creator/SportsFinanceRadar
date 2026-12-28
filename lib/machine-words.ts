import { FEATURES, type FeatureKey } from "./team-features.ts";

/**
 * Ba lỗi câu chữ mà bộ kiểm số không thấy, rút ra khi đọc lại 26 bài máy soạn đầu tiên (28/12/2026):
 * hạng viết ngược chiều, câu "trang chưa có" sai đi khi trang có thêm số, và câu mẫu lặp nguyên văn từ bài này sang bài khác.
 * Hàm thuần; chỉ dùng cho bài máy soạn (`finish()` trong `lib/machine-article.ts`).
 */
type Lang = "vi" | "en";

/** Chiều tốt của dữ kiện trong một dòng thứ hạng; nhãn không phải dòng thứ hạng thì null. */
function rankSide(label: string, lang: Lang): "high" | "low" | null {
  const body = label.match(lang === "vi" ? /^thứ hạng trong giải: (.+)$/iu : /^league rank: (.+)$/i)?.[1]?.toLowerCase();
  if (!body) return null;
  for (const key of Object.keys(FEATURES) as FeatureKey[]) {
    const pieces = FEATURES[key][lang]("\0").toLowerCase().split("\0").filter((p) => p.trim());
    if (pieces.every((p) => body.includes(p.trim()))) return FEATURES[key].better;
  }
  return null;
}

const ORDER: Record<Lang, RegExp> = {
  vi: /(?<!\p{L})(cao|nhiều|thấp|ít) thứ (\d+|nhì|hai|ba)(?!\p{L}|\d)/giu,
  en: /\b(\d+)(?:st|nd|rd|th)[- ](highest|most|lowest|fewest)\b/gi,
};
const NAMED: Record<string, number> = { nhì: 2, hai: 2, ba: 3 };
const UP = /^(cao|nhiều|highest|most)$/i;
/** Số đội của các giải có bài máy soạn. Đếm từ đầu kia chỉ hợp lý ở nửa trên: không ai viết "cao thứ 19" để nói thấp thứ nhì. */
const TEAMS = [18, 20];

/**
 * Hạng trong bảng đếm từ đội tốt nhất. "Tỉ lệ không ghi bàn, hạng 19" là cao thứ nhì, không phải "cao thứ 19".
 * Chỉ kết luận khi bảng có dòng thứ hạng mang đúng con số đó và không dòng nào đọc xuôi được theo câu.
 */
export function backwardRanks(text: string, facts: readonly { label: string; value: string }[], lang: Lang): string[] {
  const ranks = facts.flatMap((f) => { const side = rankSide(f.label, lang), n = Number(f.value); return side && Number.isInteger(n) ? [{ side, n }] : []; });
  return [...text.normalize("NFC").matchAll(ORDER[lang])].flatMap((m) => {
    const [word, place] = lang === "vi" ? [m[1]!, m[2]!] : [m[2]!, m[1]!];
    const n = NAMED[place.toLowerCase()] ?? Number(place), side = UP.test(word) ? "high" : "low";
    const fits = ranks.some((r) => (r.n === n && r.side === side) || (n <= 9 && r.side !== side && TEAMS.some((t) => r.n === t + 1 - n)));
    return !fits && ranks.some((r) => r.n === n) ? [m[0]] : [];
  });
}

const UNTIL_LATER: Record<Lang, RegExp> = {
  vi: /(?<!\p{L})trang(?: này| web)?(?: cũng| hiện| vẫn| còn)* chưa (?:có|đo|theo dõi|công bố|thu thập)(?!\p{L})/giu,
  en: /\b(?:this|the|our) site (?:does not|doesn['’]t|has not|hasn['’]t) yet\b|\bthis site has yet to\b|\bwe (?:do not|don['’]t|have not|haven['’]t) yet\b/gi,
};
/** Câu nói trang chưa có thứ gì đó: đúng hôm nay, sai ngay khi trang có thêm, mà bài thì đứng yên. */
export const expiringClaims = (text: string, lang: Lang): string[] => [...new Set([...text.normalize("NFC").matchAll(UNTIL_LATER[lang])].map((m) => m[0]))];

/** Từ bao nhiêu bài đang đăng đã có nguyên câu thì coi là câu mẫu. */
export const WORN = 3;
const MIN_WORDS = 7;
const split = (text: string) => text.normalize("NFC").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim());
const same = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Câu dài không có con số nào mà ít nhất `WORN` bài đang đăng đã viết y nguyên. Câu nêu số thì khuôn giống nhau là thường, không tính. */
export function wornSentences(text: string, published: readonly string[]): string[] {
  const mine = [...new Set(split(text).filter((s) => !/\d/.test(s) && same(s).split(" ").length >= MIN_WORDS))];
  if (mine.length === 0) return [];
  const others = published.map((p) => new Set(split(p).map(same)));
  return mine.filter((s) => others.filter((o) => o.has(same(s))).length >= WORN);
}
