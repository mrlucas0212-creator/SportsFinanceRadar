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
function write(slug: string | null) {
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
const useFavourite = () => useSyncExternalStore<string | null | undefined>(subscribe, read, () => undefined);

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
          <button type="button" className="text-sm underline" onClick={() => write(null)}>
            {text.remove}
          </button>
        </>
      ) : (
        <>
          <button type="button" className={BUTTON} onClick={() => write(slug)}>
            {text.choose}
          </button>
          <span className="text-sm text-neutral-600">{text.hint}</span>
        </>
      )}
    </div>
  );
}

const TONE = { win: "bg-green-700", draw: "bg-neutral-500", loss: "bg-red-700" } as const;

/** Trang chủ: thẻ của đội đã chọn, hoặc một dòng mời chọn. `cards` được dựng sẵn cho mọi đội; trình duyệt chỉ chọn thẻ nào để hiện. */
export function MyTeam({ cards, locale, browse }: { cards: TeamCard[]; locale: Locale; browse: string }) {
  const text = favouriteText(locale);
  const mine = useFavourite();
  if (mine === undefined) return null;
  const card = cards.find((c) => c.slug === mine);
  if (!card) {
    return (
      <p className="mb-12 text-sm text-neutral-600">
        {text.prompt}{" "}
        <Link href={browse} className="font-semibold underline">
          {text.promptLink}
        </Link>
      </p>
    );
  }
  return (
    <section aria-labelledby="doi-cua-ban" className="mb-12 rounded border border-neutral-900 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="doi-cua-ban" className="text-sm font-semibold tracking-wide text-neutral-600 uppercase">
          {text.title}
        </h2>
        <button type="button" className="text-sm underline" onClick={() => write(null)}>
          {text.remove}
        </button>
      </div>
      <p className="mt-1 text-2xl font-bold">
        <Link href={card.href} className="hover:underline">
          {card.name}
        </Link>
      </p>
      <p className="mt-1">
        {card.league} · {text.position(card.rank, card.points, card.played)}
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {card.next && (
          <div>
            <h3 className="text-sm text-neutral-600">{text.next}</h3>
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
            <h3 className="text-sm text-neutral-600">{text.last}</h3>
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
      <p className="mt-4 text-sm text-neutral-600">{text.stored}</p>
    </section>
  );
}
