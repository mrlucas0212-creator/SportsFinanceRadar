"use client";

import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";
import { isStale, STALE_TEXT } from "@/lib/stale";

// Xét lại mỗi phút: trang để mở qua đêm cũng tự hiện thông báo khi bản dựng quá hạn.
const subscribe = (notify: () => void) => { const id = setInterval(notify, 60_000); return () => clearInterval(id); };

/** Dải báo "số liệu đang chậm cập nhật". Chỉ hiện khi bản dựng đang xem đã quá hạn; không lưu gì trên máy người đọc. */
export function StaleNotice({ builtAt, locale }: { builtAt: string; locale: Locale }) {
  const stale = useSyncExternalStore(subscribe, () => isStale(builtAt, Date.now()), () => false);
  if (!stale) return null;
  const text = STALE_TEXT[locale];
  const when = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(builtAt));
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-100 px-4 py-2 text-sm text-neutral-900">
      <p className="mx-auto max-w-6xl"><strong>{text.title}.</strong> {text.body(when)}</p>
    </div>
  );
}
