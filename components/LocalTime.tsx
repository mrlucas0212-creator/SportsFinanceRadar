"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";

const HOME_ZONE = "Asia/Ho_Chi_Minh";
const never = () => () => {};
/** Máy chủ và lần vẽ đầu dùng giờ Việt Nam; sau đó đổi sang giờ của máy người xem. */
export const useZone = () => useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE, () => HOME_ZONE);

/**
 * `confirmed = false`: nguồn mới biết ngày dự kiến, giờ trong `iso` là giờ tạm (00:00 UTC). Chỉ hiện ngày, đọc theo UTC để
 * không bị lệch sang hôm trước hay hôm sau theo múi giờ người xem, và nói rõ là chưa chốt.
 */
export function LocalTime({ iso, locale, time = true, confirmed = true }: { iso: string; locale: Locale; time?: boolean; confirmed?: boolean }) {
  const timeZone = useZone();
  if (!confirmed) {
    const day = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "short" }).format(new Date(iso));
    return <time dateTime={iso.slice(0, 10)}>{locale === "vi" ? `Dự kiến ${day}, chưa chốt giờ` : `Around ${day}, time to be confirmed`}</time>;
  }
  const text = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", {
    timeZone, weekday: "short", day: "numeric", month: locale === "vi" ? "numeric" : "short", ...(time && { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  }).format(new Date(iso));
  return <time dateTime={iso}>{text}</time>;
}

export function ZoneNote({ locale }: { locale: Locale }) {
  const zone = useZone();
  // Trình duyệt vẫn trả tên cũ "Asia/Saigon".
  const vietnam = zone === HOME_ZONE || zone === "Asia/Saigon";
  if (locale === "vi") return <>{vietnam ? "Giờ hiển thị là giờ Việt Nam." : `Giờ hiển thị theo múi giờ ${zone.replaceAll("_", " ")}.`}</>;
  return <>{vietnam ? "Times shown in Vietnam time." : `Times shown in the ${zone.replaceAll("_", " ")} time zone.`}</>;
}

/**
 * Trang được dựng sẵn và chỉ dựng lại vài giờ một lần, nên "đã tới giờ bóng lăn chưa" phải hỏi máy người xem, không hỏi lúc dựng.
 * Máy chủ và lần vẽ đầu luôn coi như chưa tới giờ; sau đó trình duyệt đổi sang `after` nếu đã qua.
 */
export function ByKickoff({ iso, before, after, confirmed = true }: { iso: string; before: ReactNode; after: ReactNode; confirmed?: boolean }) {
  // Giờ chưa chốt thì không biết đã bóng lăn chưa: giữ trạng thái "chưa đá".
  const started = useSyncExternalStore(never, () => confirmed && Date.now() >= Date.parse(iso), () => false);
  return <>{started ? after : before}</>;
}
