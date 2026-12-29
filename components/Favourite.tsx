"use client";

import Link from "@/components/Link";
import { useSyncExternalStore } from "react";
import { LocalTime } from "@/components/LocalTime";
import { FAVOURITE_EVENT, FAVOURITE_KEY, favouriteText, parseFavourite, type TeamCard } from "@/lib/favourite";
import type { Locale } from "@/lib/i18n";

// Trình duyệt chặn bộ nhớ (chế độ riêng tư, cài đặt) thì coi như chưa chọn, không báo lỗi.
function read(): string | null {
  try {
    return parseFavourite(window.localStorage.getItem(FAVOURITE_KEY));
  } catch {
    return null;
  }
}
/** Ghi đội đã chọn vào bộ nhớ của trình duyệt; null là bỏ chọn. */
export function writeFavourite(slug: string | null) {
  try {
    if (slug === null) window.localStorage.removeItem(FAVOURITE_KEY);
    else window.localStorage.setItem(FAVOURITE_KEY, slug);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(FAVOURITE_EVENT));
}
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(FAVOURITE_EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(FAVOURITE_EVENT, notify);
  };
}
/** undefined: chưa biết (máy chủ và lần vẽ đầu); null: chưa chọn. */
export const useFavourite = () => useSyncExternalStore<string | null | undefined>(subscribe, read, () => undefined);

const BUTTON = "rounded border border-neutral-900 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-900 hover:text-white";

/** Nút trên trang đội. Trước khi trình duyệt đọc xong bộ nhớ thì giữ chỗ, để trang không giật. */
export function FavouriteButton({ slug, locale }: { slug: string; locale: Locale }) {
  const text = favouriteText(locale);
  const mine = useFavourite();
  return (
    <div className="mt-4 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
      {mine === undefined ? null : mine === slug ? (
        <>
          <span className="text-sm font-semibold">{text.chosen}</span>
          <button type="button" className="text-sm underline" onClick={() => writeFavourite(null)}>
            {text.remove}
          </button>
        </>
      ) : (
        <>
          <button type="button" className={BUTTON} onClick={() => writeFavourite(slug)}>
            {text.choose}
          </button>
          <span className="text-sm text-neutral-600">{text.hint}</span>
        </>
      )}
    </div>
  );
}

const CARD = "rounded-2xl border border-neutral-200 bg-white p-4 shadow-card";
const TONE = { win: "bg-green-700", draw: "bg-neutral-500", loss: "bg-red-700" } as const;

/** Trang chủ: thẻ của đội đã chọn, hoặc một dòng mời chọn. `cards` được dựng sẵn cho mọi đội; trình duyệt chỉ chọn thẻ nào để hiện. */
export function MyTeam({ cards, locale, browse }: { cards: TeamCard[]; locale: Locale; browse: string }) {
  const text = favouriteText(locale);
  const mine = useFavourite();
  const card = mine ? cards.find((c) => c.slug === mine) : undefined;
  // Lần vẽ đầu chưa biết người đọc đã chọn đội chưa: hiện lời mời (đúng với đa số) để cột không giật.
  if (!card) {
    return (
      <section aria-labelledby="doi-cua-ban" className={CARD}>
        <h2 id="doi-cua-ban" className="text-lg font-semibold">{text.title}</h2>
        <p className="mt-1 mb-3 text-sm text-neutral-600">{text.prompt}</p>
        <Link href={browse} className="flex min-h-11 items-center justify-center rounded-xl border border-neutral-300 px-3 text-sm font-semibold hover:border-accent hover:text-accent">
          {text.promptLink}
        </Link>
      </section>
    );
  }
  return (
    <section aria-labelledby="doi-cua-ban" className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="doi-cua-ban" className="text-lg font-semibold">
          {text.title}
        </h2>
        <button type="button" className="text-sm underline" onClick={() => writeFavourite(null)}>
          {text.remove}
        </button>
      </div>
      <p className="mt-1 text-xl font-bold">
        <Link href={card.href} className="hover:underline">
          {card.name}
        </Link>
      </p>
      <p className="mt-1 text-sm">
        {card.league} · {text.position(card.rank, card.points, card.played)}
      </p>
      <div className="mt-3 grid gap-3">
        {card.next && (
          <div>
            <h3 className="text-sm text-neutral-600">{text.next}{card.next.cup && ` · ${card.next.cup}`}</h3>
            <p className="mt-1 font-semibold">
              <Link href={card.next.href} className="hover:underline">
                {text.versus(card.next.opponent, card.next.home)}
              </Link>
            </p>
            <p className="text-sm text-neutral-600">
              <LocalTime iso={card.next.kickoff_at} confirmed={card.next.confirmed} locale={locale} />
            </p>
            <p className="mt-1 text-sm">{card.next.chance ? text.chance(card.next.chance) : text.pending}</p>
          </div>
        )}
        {card.last && (
          <div>
            <h3 className="text-sm text-neutral-600">{text.last}{card.last.cup && ` · ${card.last.cup}`}</h3>
            <p className="mt-1 font-semibold">
              <Link href={card.last.href} className="hover:underline">
                {card.last.home} {card.last.score} {card.last.away}
              </Link>
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${TONE[card.last.result]}`} aria-hidden />
              {text.result[card.last.result]}
            </p>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-neutral-600">{text.stored}</p>
    </section>
  );
}
