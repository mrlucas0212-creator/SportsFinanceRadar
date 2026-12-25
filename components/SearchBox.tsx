"use client";

import Link from "@/components/Link";
import { useState, useSyncExternalStore } from "react";
import { crest } from "@/components/Crest";
import { searchItems, SEARCH_TEXT, type SearchItem } from "@/lib/search";
import type { Locale } from "@/lib/i18n";

const noChange = () => () => {};

/** Ô tìm kiếm: lọc ngay trong trình duyệt trên danh sách dựng sẵn. Không gửi từ khoá đi đâu, không lưu gì trên máy. */
export function SearchBox({ items, locale }: { items: SearchItem[]; locale: Locale }) {
  const text = SEARCH_TEXT[locale];
  // Từ khoá có sẵn trong địa chỉ (?q=...) được điền vào ô: nhờ đó máy tìm kiếm và liên kết chia sẻ dẫn thẳng tới kết quả.
  // Đọc ở trình duyệt sau khi trang hiện, vì trang dựng sẵn không biết tham số của địa chỉ.
  const fromUrl = useSyncExternalStore(noChange, () => new URLSearchParams(window.location.search).get("q") ?? "", () => "");
  const [typedQuery, setQuery] = useState<string | null>(null);
  const query = typedQuery ?? fromUrl;
  const found = searchItems(items, query);
  const typed = query.trim().length >= 2;
  return (
    <div>
      <label htmlFor="search" className="sr-only">{text.label}</label>
      <input
        id="search"
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={text.placeholder}
        className="h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
      />
      <p className="mt-2 text-sm text-neutral-600" aria-live="polite">
        {typed ? (found.length ? text.count(found.length) : text.none) : text.hint}
      </p>
      {found.length > 0 && (
        <ul className="mt-3 divide-y divide-neutral-200 rounded-xl border border-neutral-200">
          {found.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-neutral-50">
                {item.kind === "team" || item.kind === "league" ? crest({ code: item.code, crest: item.crest }, "md", item.kind === "league") : <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-neutral-100 text-xs font-bold text-neutral-600">{item.kind === "series" ? "%" : item.kind === "article" ? "¶" : item.kind === "knowledge" ? "✓" : "Aa"}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{item.name}</span>
                  <span className="block truncate text-xs text-neutral-600">{item.sub ?? text.kind[item.kind]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
