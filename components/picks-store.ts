import { PICKS_EVENT, PICKS_KEY, type Picks } from "@/lib/picks";

/** Kho lựa chọn "Bạn đoán" trong bộ nhớ của trình duyệt, dùng chung cho trang trận và bảng so tài. */
// Trình duyệt chặn bộ nhớ (chế độ riêng tư, cài đặt) thì coi như chưa chọn, không báo lỗi.
export function readPicks(): string {
  try {
    return window.localStorage.getItem(PICKS_KEY) ?? "";
  } catch {
    return "";
  }
}
export function writePicks(picks: Picks) {
  try {
    window.localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(PICKS_EVENT));
}
export function subscribePicks(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(PICKS_EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(PICKS_EVENT, notify);
  };
}
