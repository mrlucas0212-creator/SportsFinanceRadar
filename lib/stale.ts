import type { Locale } from "./i18n.ts";

/**
 * Chế độ dự phòng: trang dựng lại sau mỗi lượt nạp số liệu (khoảng 3 giờ một lần). Nếu bản đang xem đã quá hạn dưới đây
 * thì việc nạp hoặc việc triển khai đang trục trặc, và người đọc cần được báo là số có thể chưa mới. Hàm thuần.
 */
export const STALE_AFTER_HOURS = 12;

export function isStale(builtAt: string, now: number, hours = STALE_AFTER_HOURS): boolean {
  const built = Date.parse(builtAt);
  return Number.isFinite(built) && now - built > hours * 3_600_000;
}

export const STALE_TEXT: Record<Locale, { title: string; body: (when: string) => string }> = {
  vi: { title: "Số liệu đang chậm cập nhật", body: (when) => `Trang được cập nhật lần cuối lúc ${when}. Tỉ số, lịch đấu và số tài chính có thể chưa phải mới nhất. Chúng tôi đang xử lý.` },
  en: { title: "Data is behind", body: (when) => `This site was last updated at ${when}. Scores, fixtures and finance figures may not be the latest. We are working on it.` },
};
