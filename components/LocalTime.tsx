"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";

const HOME_ZONE = "Asia/Ho_Chi_Minh";
const never = () => () => {};
/** Máy chủ và lần vẽ đầu dùng giờ Việt Nam; sau đó đổi sang giờ của máy người xem. */
const useZone = () => useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE, () => HOME_ZONE);

export function LocalTime({ iso, locale, time = true }: { iso: string; locale: Locale; time?: boolean }) {
  const timeZone = useZone();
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
export function ByKickoff({ iso, before, after }: { iso: string; before: ReactNode; after: ReactNode }) {
  const started = useSyncExternalStore(never, () => Date.now() >= Date.parse(iso), () => false);
  return <>{started ? after : before}</>;
}
