"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import Link from "@/components/Link";
import { Icon, navMark } from "@/components/NavIcon";
import type { Locale } from "@/lib/i18n";
import { isCurrent, NAV_TEXT, type NavEntry, type SiteNav } from "@/lib/nav";

/** Điện thoại: thanh đáy gồm các mục chính và nút "Thêm" mở tấm chứa mọi giải và nhóm Khám phá. Dùng thẻ dialog của trình duyệt nên phím Esc và tiêu điểm tự đúng. */
export function BottomNav({ nav, locale }: { nav: SiteNav; locale: Locale }) {
  const path = usePathname();
  const text = NAV_TEXT[locale];
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  const groups: [string, NavEntry[]][] = [[text.leagues, [...nav.leagues, ...nav.others]], [text.explore, nav.explore]];
  const inSheet = groups.some(([, items]) => items.some((e) => isCurrent(e, path)));
  const tab = (on: boolean) => `flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${on ? "text-accent" : "text-neutral-600"}`;
  return (
    <>
      <nav aria-label={text.label} className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur md:hidden">
        <ul className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
          {nav.main.map((e) => {
            const on = isCurrent(e, path);
            return <li key={e.href}><Link href={e.href} aria-current={on ? "page" : undefined} className={tab(on)}>{navMark(e)}{e.label}</Link></li>;
          })}
          <li><button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()} className={tab(inSheet)}><Icon name="more" size={22} />{text.more}</button></li>
        </ul>
      </nav>
      <dialog ref={sheet} aria-label={text.more} onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="nav-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border-t border-neutral-300 bg-white text-neutral-900 md:hidden">
        <div className="px-4 pt-2 pb-6">
          <div className="sticky top-0 -mx-4 flex items-center justify-between bg-white px-4 py-1">
            <p className="font-display text-lg font-semibold">{text.more}</p>
            <button type="button" onClick={close} className="min-h-11 px-2 font-semibold text-accent">{text.close}</button>
          </div>
          {groups.map(([title, items]) => items.length > 0 && (
            <div key={title} className="mt-3">
              <h2 className="mb-1 font-sans text-[13px] font-semibold text-neutral-600">{title}</h2>
              <ul className="grid grid-cols-2 gap-2">
                {items.map((e) => {
                  const on = isCurrent(e, path);
                  return (
                    <li key={e.href}>
                      <Link href={e.href} onClick={close} aria-current={on ? "page" : undefined} className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-sm leading-tight font-semibold ${on ? "border-accent text-accent" : "border-neutral-200 bg-neutral-50"}`}>
                        {navMark(e)}{e.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}
