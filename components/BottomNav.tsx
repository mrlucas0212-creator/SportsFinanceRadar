"use client";

import Link from "@/components/Link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; icon: "home" | "news" | "search" | "index" | "finance" | "score"; /** Tiền tố đường dẫn được coi là đang ở mục này. */ match?: string[] };

const ICONS: Record<NavItem["icon"], string> = {
  home: "M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h4",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm5 11.5L20 20",
  index: "M4 19h16M7 16v-5m5 5V6m5 10v-8",
  finance: "M4 17l5-6 4 3 7-9M15 5h5v5",
  score: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3",
};

/** Thanh điều hướng đáy, chỉ hiện trên màn hình hẹp. Mục đang xem được đánh dấu bằng `aria-current`. */
export function BottomNav({ items, label }: { items: NavItem[]; label: string }) {
  const path = usePathname();
  const active = (item: NavItem) => (item.match ? item.match.some((m) => path.startsWith(m)) : path === item.href);
  return (
    <nav aria-label={label} className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const on = active(item);
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${on ? "text-accent" : "text-neutral-600"}`}>
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={on ? 2.2 : 1.7} strokeLinecap="round" strokeLinejoin="round">
                  <path d={ICONS[item.icon]} />
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
