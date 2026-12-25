"use client";

import { usePathname } from "next/navigation";
import Link from "@/components/Link";
import { navMark } from "@/components/NavIcon";
import type { Locale } from "@/lib/i18n";
import { isCurrent, NAV_TEXT, type NavEntry, type SiteNav } from "@/lib/nav";

/**
 * Cột menu bên trái, có ở mọi trang. Màn hình rộng: biểu tượng kèm chữ. Máy tính bảng: thu còn cột hẹp, bốn mục chính vẫn có chữ nhỏ bên dưới
 * vì máy cảm ứng không trỏ chuột để xem tên được. Điện thoại dùng thanh đáy (BottomNav).
 */
export function SideNav({ nav, locale }: { nav: SiteNav; locale: Locale }) {
  const path = usePathname();
  const text = NAV_TEXT[locale];
  const link = (e: NavEntry, small = false) => {
    const on = isCurrent(e, path);
    return (
      <li key={e.href}>
        <Link href={e.href} title={e.label} aria-current={on ? "page" : undefined}
          className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center font-semibold xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-left ${on ? "bg-accent text-white" : "hover:bg-neutral-100"}`}>
          {navMark(e)}
          <span className={small ? "sr-only xl:not-sr-only" : "text-[11px] leading-tight xl:text-[15px]"}>{e.label}</span>
        </Link>
      </li>
    );
  };
  const head = "sr-only xl:not-sr-only xl:mb-1 xl:block xl:px-3 xl:text-[13px] xl:font-semibold xl:text-neutral-600";
  const group = "mt-3 border-t border-neutral-200 pt-3";
  return (
    <nav aria-label={text.label} className="side-nav sticky top-(--bar) hidden h-[calc(100dvh-var(--bar))] overflow-y-auto border-r border-neutral-200 bg-white px-2 py-3 md:block xl:px-3">
      <ul className="space-y-0.5">{nav.main.map((e) => link(e))}</ul>
      {nav.leagues.length > 0 && (
        <div className={group}>
          <h2 className={`font-sans ${head}`}>{text.leagues}</h2>
          <ul>{nav.leagues.map((e) => link(e, true))}</ul>
          {nav.others.length > 0 && (
            <details className="group hidden xl:block" open={nav.others.some((e) => isCurrent(e, path)) || undefined}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-3 text-[15px] font-semibold hover:bg-neutral-100 [&::-webkit-details-marker]:hidden">
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180"><path d="M7 10l5 5 5-5" /></svg>
                {text.others}
                <span className="ml-auto text-xs font-normal text-neutral-600">{nav.others.length}</span>
              </summary>
              <ul>{nav.others.map((e) => link(e, true))}</ul>
            </details>
          )}
        </div>
      )}
      <div className={group}>
        <h2 className={`font-sans ${head}`}>{text.explore}</h2>
        <ul>{nav.explore.map((e) => link(e, true))}</ul>
      </div>
    </nav>
  );
}
