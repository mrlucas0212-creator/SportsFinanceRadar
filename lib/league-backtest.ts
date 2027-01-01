import type { Locale } from "./i18n.ts";
import type { LeagueKey } from "./leagues.ts";

/**
 * Kết quả kiểm lại Radar AI riêng cho giải mở sau năm giải lớn (chạy 01/01/2027): mỗi ngày đá chỉ thấy kết quả có trước ngày đó.
 * Chỉ có kết quả, không có tham số. Mở thêm giải nào thì phải kiểm trước rồi ghi con số ở đây; trang trận in đúng các số này.
 * `baseline_accuracy`: đúng bao nhiêu nếu lúc nào cũng chọn chủ nhà.
 */
export type LeagueBacktest = { season: string; matches: number; accuracy: number; baseline_accuracy: number; /** Nửa đầu mùa, Radar AI không hơn mốc tần suất. */ late_edge: boolean };
export const LEAGUE_BACKTEST: Partial<Record<LeagueKey, LeagueBacktest>> = {
  championship: { season: "2025/26", matches: 557, accuracy: 0.438, baseline_accuracy: 0.415, late_edge: true },
};

const pct = (x: number, locale: Locale) => `${(x * 100).toFixed(1).replace(".", locale === "vi" ? "," : ".")}%`;
/** Câu "tin được đến đâu" của riêng giải; giải không có số riêng thì null để trang dùng câu chung. */
export function leagueTrust(key: LeagueKey, name: string, locale: Locale): string | null {
  const b = LEAGUE_BACKTEST[key];
  if (!b) return null;
  return locale === "vi"
    ? `Kiểm lại riêng ở ${name}: trên ${b.matches} trận mùa ${b.season}, Radar AI chọn đúng kết quả ${pct(b.accuracy, locale)} số trận, so với ${pct(b.baseline_accuracy, locale)} nếu lúc nào cũng chọn chủ nhà. Mức hơn này còn nhỏ.${b.late_edge ? " Ở nửa đầu mùa đó, Radar AI không hơn cách đoán theo tần suất chung; lợi thế chỉ rõ ở nửa sau." : ""}`
    : `Tested separately on the ${name}: across ${b.matches} matches in ${b.season}, Radar AI called the result in ${pct(b.accuracy, locale)} of them, against ${pct(b.baseline_accuracy, locale)} for always picking the home side. That is a small edge.${b.late_edge ? " In the first half of that season it did no better than guessing from overall frequencies; the gain came in the second half." : ""}`;
}
