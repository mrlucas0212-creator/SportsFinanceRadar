"use client";

import { useState } from "react";
import { countOn, lastDay, monthGrid, monthOf, shiftMonth, type SeasonDays } from "@/lib/board";
import { HOME_TEXT } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";

const ARROW = "grid size-11 place-items-center rounded-xl hover:bg-neutral-100 disabled:opacity-30";

/** Lịch tháng của cả mùa: mỗi ngày kèm số trận, ngày không có trận thì không bấm được. Chỉ tải khi có người mở. */
export function SeasonCalendar({ days, picked, today, locale, onPick }: { days: SeasonDays; picked: string; today: string; locale: Locale; onPick: (day: string) => void }) {
  const text = HOME_TEXT[locale], first = monthOf(days.from), last = monthOf(lastDay(days));
  const [month, setMonth] = useState(() => [first, monthOf(picked), last].sort()[1]!);
  const name = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", ...o }).format(new Date(`${day}T00:00:00Z`));
  const title = locale === "vi" ? `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}` : name(`${month}-01`, { month: "long", year: "numeric" });
  return (
    <div className="border-y border-neutral-200 bg-neutral-50 px-3 py-3 sm:px-4">
      <div className="mx-auto max-w-md">
        <div className="flex items-center justify-between">
          <button type="button" aria-label={text.prevMonth} disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))} className={ARROW}>‹</button>
          <b aria-live="polite">{title}</b>
          <button type="button" aria-label={text.nextMonth} disabled={month >= last} onClick={() => setMonth(shiftMonth(month, 1))} className={ARROW}>›</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {text.week.map((w) => <span key={w} aria-hidden="true" className="py-1 text-xs font-semibold text-neutral-600">{w}</span>)}
          {monthGrid(month).map((d, i) => {
            if (!d) return <span key={i} />;
            const n = countOn(days, d);
            return (
              <button key={d} type="button" disabled={n === 0} aria-pressed={d === picked} aria-current={d === today ? "date" : undefined} aria-label={`${name(d, { weekday: "long", day: "numeric", month: "long" })}, ${text.count(n)}`} onClick={() => onPick(d)}
                className="min-h-12 rounded-lg leading-tight tabular-nums hover:bg-neutral-200 disabled:text-neutral-400 disabled:hover:bg-transparent aria-[current=date]:ring-1 aria-[current=date]:ring-accent aria-pressed:bg-accent aria-pressed:text-white">
                <span className="block font-semibold">{Number(d.slice(8))}</span>
                <span className="block text-[11px] opacity-75">{n > 0 ? n : " "}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
