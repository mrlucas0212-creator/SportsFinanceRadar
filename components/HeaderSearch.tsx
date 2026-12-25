"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/NavIcon";
import type { Locale } from "@/lib/i18n";
import { NAV_TEXT } from "@/lib/nav";
import { searchPath } from "@/lib/search";

/** Ô tìm ở thanh trên: gửi sang trang Tìm kiếm (?q=), nơi việc lọc chạy trong trình duyệt. Phím "/" đưa con trỏ vào ô, trừ khi đang gõ ở ô khác. */
export function HeaderSearch({ locale }: { locale: Locale }) {
  const input = useRef<HTMLInputElement>(null);
  const text = NAV_TEXT[locale];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || !input.current?.offsetParent) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      input.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form action={searchPath(locale)} role="search" className="relative hidden w-full max-w-md md:block">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-neutral-600"><Icon name="search" size={18} /></span>
      <input ref={input} type="search" name="q" minLength={2} required autoComplete="off" enterKeyHint="search" aria-label={text.search} placeholder={text.search} title={text.searchHint}
        className="peer h-11 w-full rounded-xl border border-neutral-300 bg-neutral-100 pr-12 pl-11 text-[15px] outline-none placeholder:text-neutral-600 focus:border-accent" />
      <kbd aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 my-auto grid size-6 place-items-center rounded-md border border-neutral-300 font-sans text-xs text-neutral-600 peer-focus:hidden">/</kbd>
    </form>
  );
}
