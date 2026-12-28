/**
 * Sổ sai số, bước đếm. Kết quả bất ngờ từng trận không nói lên gì: đã nói 10% thì mười lần phải có một lần xảy ra.
 * Câu hỏi đúng là số lần xảy ra có nhiều hơn hẳn số đã nói không. Chỉ khi nhiều hơn rõ mới đáng mở từng trận ra xem.
 */
export type SurpriseRow = { source: string; matches: number; calls: number; expected: number; variance: number; happened: number };

/**
 * Kỳ vọng dưới chừng này lần xảy ra thì chưa kết luận: xấp xỉ chuẩn chưa dùng được, và một hai lần lệch đã đổi kết quả.
 * Khoảng một phần năm số trận có một kết quả bị nói dưới 15%, nên mốc này tới vào quãng 250 trận đã chấm.
 */
export const SURPRISE_MIN_EXPECTED = 5;

/** Hàm phân phối chuẩn tích luỹ (Abramowitz–Stegun 26.2.17, sai số dưới 1e-7). */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}

/** Xác suất thấy ít nhất chừng này lần xảy ra nếu các xác suất đã nói là đúng (xấp xỉ chuẩn, có hiệu chỉnh liên tục). */
export function surpriseP(row: Pick<SurpriseRow, "expected" | "variance" | "happened">): number {
  if (row.variance <= 0) return 1;
  return 1 - normalCdf((row.happened - 0.5 - row.expected) / Math.sqrt(row.variance));
}

export function surpriseLine(row: SurpriseRow): string {
  const head = `Sổ sai số ${row.source}: ${row.calls} lần nói dưới 15% ở ${row.matches} trận, kỳ vọng ${row.expected.toFixed(1)} lần xảy ra, thực tế ${row.happened}`;
  if (row.expected < SURPRISE_MIN_EXPECTED) return `${head}. Kỳ vọng chưa tới ${SURPRISE_MIN_EXPECTED} lần nên chưa kết luận.`;
  const p = surpriseP(row);
  return p < 0.05
    ? `${head}; p = ${p.toFixed(3)}. NHIỀU HƠN RÕ: mở từng trận bất ngờ ra xem và xếp loại vào model_reviews.`
    : `${head}; p = ${p.toFixed(3)}. Trong mức may rủi, không có gì để sửa.`;
}
