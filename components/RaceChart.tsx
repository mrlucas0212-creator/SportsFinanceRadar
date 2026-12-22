"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Race } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";

type Props = { race: Race; locale: Locale; label: string; help: string; tableLabel: string; dateLabel: string };

const pct = (p: number | null) => (p === null ? "–" : p > 0 && p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

/** Xác suất của vài đội theo thời gian. Hình co giãn theo khung; chữ là HTML nên không bị thu nhỏ trên điện thoại. */
export function RaceChart({ race, locale, label, help, tableLabel, dateLabel }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const { times, series } = race;
  const stamps = times.map((t) => Date.parse(t));
  const start = stamps[0]!;
  const span = stamps.at(-1)! - start || 1;
  const x = (i: number) => ((stamps[i]! - start) / span) * 100;
  const top = Math.max(...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const high = top > 0.5 ? 1 : top > 0.25 ? 0.5 : 0.25;
  const ticks = [0, high / 2, high];
  const y = (p: number) => 100 - (p / high) * 100;
  const day = (i: number, long = false) =>
    new Date(times[i]!).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: long ? "long" : "numeric", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" });
  const path = (values: (number | null)[]) => {
    let d = "";
    let open = false;
    values.forEach((v, i) => {
      if (v === null) return void (open = false);
      d += `${open ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`;
      open = true;
    });
    return d;
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * 100;
    let best = 0;
    times.forEach((_, i) => {
      if (Math.abs(x(i) - at) < Math.abs(x(best) - at)) best = i;
    });
    setActive(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => Math.min(times.length - 1, Math.max(0, (i ?? times.length - 1) + move)));
  };

  const shown = active ?? times.length - 1;
  const ranked = [...series].sort((a, b) => (b.values[shown] ?? -1) - (a.values[shown] ?? -1));
  const read = `${day(shown, true)}: ${ranked.map((s) => `${s.name} ${pct(s.values[shown] ?? null)}`).join(", ")}`;
  return (
    <div className="text-sm text-neutral-600">
      {/* Chú giải kiêm bảng đọc số: đổi theo điểm đang trỏ, mặc định là lần mới nhất. */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-neutral-900">
        {ranked.map((s) => (
          <li key={s.team_id} className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-4 rounded" style={{ background: s.color }} />
            {s.name} <span className="font-bold tabular-nums">{pct(s.values[shown] ?? null)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 tabular-nums">{day(shown, true)}</p>
      <div className="mt-2 flex gap-2">
        <div className="min-w-0 flex-1">
          <div
            role="slider"
            tabIndex={0}
            aria-label={`${label}. ${help}`}
            aria-valuemin={0}
            aria-valuemax={times.length - 1}
            aria-valuenow={shown}
            aria-valuetext={read}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
            onKeyDown={onKey}
            className="relative h-56 touch-pan-y sm:h-72"
          >
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 h-px bg-neutral-200" style={{ top: `${y(t)}%` }} />
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
              {series.map((s) => (
                <path key={s.team_id} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            {active !== null && <div className="absolute inset-y-0 w-px bg-neutral-400" style={{ left: `${x(shown)}%` }} />}
            {series.map((s) => {
              const v = s.values[shown];
              return v === null || v === undefined ? null : (
                <div key={s.team_id} className="absolute size-2.5 -translate-1/2 rounded-full ring-2 ring-white" style={{ left: `${x(shown)}%`, top: `${y(v)}%`, background: s.color }} />
              );
            })}
          </div>
          <div className="mt-2 flex justify-between tabular-nums">
            <span>{day(0)}</span>
            <span>{day(times.length - 1)}</span>
          </div>
        </div>
        <div aria-hidden className="relative h-56 w-10 tabular-nums sm:h-72">
          {ticks.map((t) => (
            <span key={t} className="absolute left-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {Math.round(t * 1000) / 10}%
            </span>
          ))}
        </div>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer py-1 underline">{tableLabel}</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-neutral-900 tabular-nums">
            <thead className="border-b border-neutral-900 text-left">
              <tr>
                <th scope="col" className="py-1 pr-3">{dateLabel}</th>
                {series.map((s) => (
                  <th key={s.team_id} scope="col" className="px-2 py-1 text-right">{s.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {times.map((t, i) => (
                <tr key={t} className="border-b border-neutral-200">
                  <th scope="row" className="py-1 pr-3 text-left font-normal whitespace-nowrap">{day(i, true)}</th>
                  {series.map((s) => (
                    <td key={s.team_id} className="px-2 py-1 text-right">{pct(s.values[i] ?? null)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
