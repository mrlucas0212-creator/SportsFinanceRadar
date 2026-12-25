"use client";

import type { ReactNode } from "react";

/**
 * Liên kết đổi ngôn ngữ. Trang nào cũng khai báo bản ngôn ngữ kia trong thẻ `hreflang`;
 * khi bấm, đi tới đúng bản đó để người đọc không bị đưa về trang chủ. Không có JavaScript thì về trang chủ của ngôn ngữ kia.
 */
export function LangLink({ lang, current, children }: { lang: string; current: boolean; children: ReactNode }) {
  return (
    <a
      href={`/${lang}`}
      hrefLang={lang}
      aria-current={current ? "true" : undefined}
      className="inline-flex min-h-11 min-w-9 items-center justify-center px-1 font-semibold uppercase hover:text-accent aria-[current]:text-accent"
      onClick={(e) => {
        const twin = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${lang}"]`)?.href;
        if (!twin) return;
        e.preventDefault();
        window.location.assign(new URL(twin).pathname);
      }}
    >
      {children}
    </a>
  );
}
