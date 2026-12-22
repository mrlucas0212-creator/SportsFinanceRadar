"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Locale } from "@/lib/i18n";
import { formatPeriod, formatValue, MAX_GAP_DAYS, niceTicks, withUnit, type Indicator, type Point } from "@/lib/indicator-view";

const DAY = 86_400_000;

type Props = { points: Point[]; indicator: Pick<Indicator, "unit" | "decimals" | "frequency">; locale: Locale; label: string; help: string };

/** Hình vẽ co giãn theo khung; chữ là HTML nên không bị thu nhỏ trên điện thoại. */
export function LineChart({ points, indicator, locale, label, help }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const times = points.map((p) => Date.parse(p.period));
  const start = times[0]!;
  const range = times.at(-1)! - start || 1;
  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const low = ticks[0]!;
  const high = ticks.at(-1)!;
  const step = ticks[1]! - low;
  const tickDecimals = [0, 1, 2, 3, 4, 5, 6].find((d) => Math.abs(step - Number(step.toFixed(d))) < 1e-9) ?? 6;
  const x = (i: number) => ((times[i]! - start) / range) * 100;
  const y = (v: number) => (1 - (v - low) / (high - low)) * 100;

  const maxGap = MAX_GAP_DAYS[indicator.frequency] * DAY;
  const starts = (i: number) => i === 0 || times[i]! - times[i - 1]! > maxGap;
  const path = points.map((p, i) => `${starts(i) ? "M" : "L"}${x(i).toFixed(3)} ${y(p.value).toFixed(3)}`).join("");
  // Kỳ đứng lẻ giữa hai chỗ thiếu số không có đường nối, nên phải vẽ chấm.
  const alone = points.flatMap((_, i) => (starts(i) && (i === points.length - 1 || starts(i + 1)) ? [i] : []));

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * 100;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - at) < Math.abs(x(best) - at)) best = i;
    });
    setActive(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + move)));
  };

  const shown = active ?? points.length - 1;
  const read = `${formatPeriod(points[shown]!.period, indicator.frequency, locale)}: ${withUnit(points[shown]!.value, indicator, locale)}`;
  const middle = Math.floor((points.length - 1) / 2);
  return (
    <div className="flex gap-2 text-sm text-neutral-600">
      <div className="min-w-0 flex-1 pt-10">
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${label}. ${help}`}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={shown}
          aria-valuetext={read}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
          className="relative h-64 touch-pan-y sm:h-80"
        >
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 h-px bg-neutral-200" style={{ top: `${y(t)}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
            <path d={path} fill="none" stroke="#257de0" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {active !== null && <div className="absolute inset-y-0 w-px bg-neutral-400" style={{ left: `${x(shown)}%` }} />}
          {[...new Set([...alone, shown])].map((i) => (
            <div
              key={i}
              className="absolute size-2.5 -translate-1/2 rounded-full bg-[#257de0] ring-2 ring-white"
              style={{ left: `${x(i)}%`, top: `${y(points[i]!.value)}%` }}
            />
          ))}
          {active !== null && (
            <div
              className="pointer-events-none absolute bottom-full mb-1 rounded border border-neutral-200 bg-white px-2 py-1 whitespace-nowrap text-neutral-900 shadow-sm"
              style={x(shown) > 50 ? { right: `${100 - x(shown)}%` } : { left: `${x(shown)}%` }}
            >
              {read}
            </div>
          )}
        </div>
        <div className="relative mt-2 h-5">
          <span className="absolute left-0">{formatPeriod(points[0]!.period, indicator.frequency, locale)}</span>
          <span className="absolute hidden -translate-x-1/2 sm:block" style={{ left: `${x(middle)}%` }}>
            {formatPeriod(points[middle]!.period, indicator.frequency, locale)}
          </span>
          <span className="absolute right-0">{formatPeriod(points.at(-1)!.period, indicator.frequency, locale)}</span>
        </div>
      </div>
      <div aria-hidden className="relative mt-10 h-64 w-12 tabular-nums sm:h-80">
        {ticks.map((t) => (
          <span key={t} className="absolute left-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
            {formatValue(t, tickDecimals, locale)}
            {indicator.unit === "%" && "%"}
          </span>
        ))}
      </div>
    </div>
  );
}
