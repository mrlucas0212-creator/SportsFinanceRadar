"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n";

const TEXT = {
  vi: { share: "Chia sẻ trận này", copied: "Đã chép liên kết", failed: "Không chép được, hãy chép địa chỉ trên thanh trình duyệt" },
  en: { share: "Share this match", copied: "Link copied", failed: "Could not copy, please copy the address from your browser" },
} as const;

/** Mở bảng chia sẻ của máy (điện thoại); máy không có thì chép liên kết. Không tải mã của mạng xã hội nào, không theo dõi. */
export function ShareButton({ locale, title }: { locale: Locale; title: string }) {
  const text = TEXT[locale];
  const [note, setNote] = useState<string | null>(null);
  async function share() {
    const url = window.location.href.split("#")[0]!;
    try {
      if (typeof navigator.share === "function") await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNote(text.copied);
      }
    } catch (error) {
      // Người dùng đóng bảng chia sẻ không phải là lỗi.
      if (!(error instanceof DOMException && error.name === "AbortError")) setNote(text.failed);
    }
  }
  return (
    <span className="inline-flex items-center gap-3">
      <button type="button" onClick={share} className="rounded border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100">
        {text.share}
      </button>
      <span role="status" className="text-sm text-neutral-600">{note}</span>
    </span>
  );
}
