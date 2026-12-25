/**
 * Dự đoán đã khoá còn hiệu lực với giờ bóng lăn hiện tại của trận hay không. Trận xê dịch dưới 24 giờ thì còn;
 * dời từ 24 giờ trở lên thì bản cũ hết hiệu lực (vẫn nằm trong sổ cái, không được chấm) và trận được khoá lại.
 * Cùng luật với hàm `lock_in_force()` trong cơ sở dữ liệu (0048), nơi thật sự giữ luật.
 */
const LIMIT = 86_400_000;
export const lockInForce = (lockedFor: string, kickoff: string): boolean => Math.abs(Date.parse(kickoff) - Date.parse(lockedFor)) < LIMIT;

/** Bỏ các bản đã hết hiệu lực khỏi kết quả đọc `predictions` kèm giờ đá hiện tại của trận: `select("…,kickoff_at,match:matches!inner(kickoff_at)")`. */
export const inForce = <T extends { kickoff_at: string; match: { kickoff_at: string } }>(rows: readonly T[]): T[] => rows.filter((r) => lockInForce(r.kickoff_at, r.match.kickoff_at));
