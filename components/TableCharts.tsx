"use client";

import Link from "@/components/Link";
import { Children, useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/** Vài bảng cùng chỗ, mỗi lúc hiện một. Mọi bảng đều có trong HTML; phím mũi tên đổi thẻ. */
export function Tabs({ label, labels, children }: { label: string; labels: string[]; children: ReactNode }) {
  const [at, setAt] = useState(0);
  const id = useId();
  const panels = Children.toArray(children);
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = (at + move + labels.length) % labels.length;
    setAt(next);
    document.getElementById(`${id}-t${next}`)?.focus();
  };
  return (
    <>
      <div role="tablist" aria-label={label} onKeyDown={onKey} className="mt-3 flex flex-wrap gap-2">
        {labels.map((l, i) => (
          <button key={l} id={`${id}-t${i}`} type="button" role="tab" aria-selected={i === at} aria-controls={`${id}-p${i}`} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${i === at ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 hover:border-neutral-900"}`}>
            {l}
          </button>
        ))}
      </div>
      {panels.map((p, i) => (
        <div key={i} id={`${id}-p${i}`} role="tabpanel" aria-labelledby={`${id}-t${i}`} hidden={i !== at}>
          {p}
        </div>
      ))}
    </>
  );
}

export type RankPoint = { rank: number; read: string };
export type RankZone = { from: number; to: number; label: string; tone: "up" | "mid" | "down" };

/** Hạng của một đội sau từng trận. Hạng 1 ở trên cùng. Trỏ hoặc dùng phím mũi tên để đọc từng trận. */
export function RankChart({ points, size, zones = [], label, help, first, last }: { points: RankPoint[]; size: number; zones?: RankZone[]; label: string; help: string; first: string; last: string }) {
  const [active, setActive] = useState<number | null>(null);
  const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
  const y = (rank: number) => ((rank - 1) / Math.max(1, size - 1)) * 100;
  const ticks = [...new Set([1, Math.round(size / 4), Math.round(size / 2), Math.round((size * 3) / 4), size])];
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.min(points.length - 1, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)))));
  };
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + move)));
  };
  const shown = active ?? points.length - 1;
  return (
    <div className="text-sm text-neutral-600">
      <p className="min-h-10 text-base text-neutral-900 sm:min-h-0">{points[shown]!.read}</p>
      <div className="mt-3 flex gap-2">
        <div aria-hidden className="relative my-1.5 h-48 w-5 text-right tabular-nums sm:h-56">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>{t}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div role="slider" tabIndex={0} aria-label={`${label}. ${help}`} aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={shown} aria-valuetext={points[shown]!.read}
            onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)} onKeyDown={onKey} className="relative mx-1.5 my-1.5 h-48 touch-pan-y sm:h-56">
            {/* Vạch hạng vẽ trước để nhãn của dải nằm đè lên vạch, không bị vạch gạch ngang chữ. */}
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 h-px bg-neutral-200" style={{ top: `${y(t)}%` }} />
            ))}
            {/* Dải hạng theo điều lệ: nền nhạt có chữ, không chỉ dựa vào màu. Mỗi dải rộng thêm nửa hạng về hai phía. */}
            {zones.map((z) => (
              <div key={z.label} className={`absolute inset-x-0 flex items-center justify-end pr-1.5 text-xs ${z.tone === "up" ? "bg-[#257de0]/10" : z.tone === "mid" ? "bg-[#257de0]/5" : "bg-[#f47230]/12"}`}
                style={{ top: `${Math.max(-3, y(z.from - 0.5))}%`, bottom: `${Math.max(-3, 100 - y(z.to + 0.5))}%` }}>
                <span className="rounded-sm bg-white/85 px-1 text-neutral-600">{z.label}</span>
              </div>
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
              <path d={points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(p.rank).toFixed(2)}`).join("")} fill="none" stroke="var(--c-ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {active !== null && <div className="absolute inset-y-0 w-px bg-neutral-400" style={{ left: `${x(shown)}%` }} />}
            <div className="absolute size-2.5 -translate-1/2 rounded-full bg-neutral-900 ring-2 ring-white" style={{ left: `${x(shown)}%`, top: `${y(points[shown]!.rank)}%` }} />
          </div>
          <div className="mt-2 flex justify-between">
            <span>{first}</span>
            <span>{last}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

type Side = "right" | "left" | "top" | "bottom";
const SIDE: Record<Side, string> = {
  right: "left-full top-1/2 -ml-2 -translate-y-1/2",
  left: "right-full top-1/2 -mr-2 -translate-y-1/2",
  top: "bottom-full left-1/2 -mb-2 -translate-x-1/2",
  bottom: "top-full left-1/2 -mt-2 -translate-x-1/2",
};

export type StrengthDot = { id: number; short: string; href: string; attack: number; concede: number; read: string };

/**
 * Bản đồ công–thủ: sang phải là ghi nhiều hơn, lên trên là thủng ít hơn; hai vạch đậm là mức trung bình của giải.
 * Nhãn chồng nhau thì bớt đi; trỏ hoặc Tab tới chấm nào thì đọc được đội đó.
 */
export function StrengthChart({ dots, highlight, label, help, axisX, axisY, corners, children }: {
  dots: StrengthDot[]; highlight?: number; label: string; help: string; axisX: [string, string]; axisY: [string, string]; corners: [string, string, string, string]; children: ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  // Mỗi trục có thang riêng để các chấm trải hết khung; hai vạch đậm vẫn là mức trung bình.
  const reach = (pick: (d: StrengthDot) => number) => Math.max(...dots.map((d) => Math.abs(pick(d) - 1))) * 1.18 + 0.02;
  const reachX = reach((d) => d.attack), reachY = reach((d) => d.concede);
  const x = (v: number) => 50 + ((v - 1) / reachX) * 50;
  const y = (v: number) => 50 + ((v - 1) / reachY) * 50;
  // Nhãn: đội được chọn trước, rồi các đội xa tâm nhất. Thử bốn chỗ quanh chấm; chỗ nào đè lên chấm khác, nhãn khác hoặc tràn khung thì bỏ.
  // Kích thước ước lượng theo phần trăm khung, tính cho màn hình điện thoại (khung hẹp nhất).
  const order = [...dots].sort((a, b) => Number(b.id === highlight) - Number(a.id === highlight) || Math.hypot(x(b.attack) - 50, y(b.concede) - 50) - Math.hypot(x(a.attack) - 50, y(a.concede) - 50));
  type Box = { l: number; r: number; t: number; b: number };
  const hit = (p: Box, q: Box) => !(p.r < q.l || p.l > q.r || p.b < q.t || p.t > q.b);
  const dotBox = (d: StrengthDot): Box => ({ l: x(d.attack) - 2, r: x(d.attack) + 2, t: y(d.concede) - 2, b: y(d.concede) + 2 });
  const placed = new Map<number, { box: Box; side: Side }>();
  for (const d of order) {
    const w = d.short.length * 1.95 + 1.5, h = 5, cx = x(d.attack), cy = y(d.concede);
    const options: [Side, Box][] = [
      ["right", { l: cx + 2.6, r: cx + 2.6 + w, t: cy - h / 2, b: cy + h / 2 }],
      ["left", { l: cx - 2.6 - w, r: cx - 2.6, t: cy - h / 2, b: cy + h / 2 }],
      ["top", { l: cx - w / 2, r: cx + w / 2, t: cy - 2.4 - h, b: cy - 2.4 }],
      ["bottom", { l: cx - w / 2, r: cx + w / 2, t: cy + 2.4, b: cy + 2.4 + h }],
    ];
    const fits = ([, box]: [Side, Box]) => box.l >= 0.5 && box.r <= 99.5 && box.t >= 0.5 && box.b <= 99.5
      && dots.every((o) => o.id === d.id || !hit(box, dotBox(o))) && [...placed.values()].every((p) => !hit(box, p.box));
    // Ưu tiên chỗ không nằm đè lên hai vạch trung bình.
    const clear = ([, box]: [Side, Box]) => (box.r < 49 || box.l > 51) && (box.b < 49 || box.t > 51);
    const free = options.find((o) => fits(o) && clear(o)) ?? options.find(fits);
    if (free) placed.set(d.id, { box: free[1], side: free[0] });
  }
  const shown = dots.find((d) => d.id === (active ?? highlight));
  return (
    <div className="text-sm text-neutral-600">
      <p className="min-h-12 max-w-3xl text-base text-neutral-900 sm:min-h-6">{shown?.read ?? help}</p>
      <div className="mt-3 grid gap-x-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="max-w-xl">
        <div className="flex justify-between text-xs uppercase tracking-wide">
          <span>{corners[0]}</span>
          <span className="text-right">{corners[1]}</span>
        </div>
        <div role="group" aria-label={label} className="relative mt-1 aspect-square w-full border border-neutral-200 bg-white" onPointerLeave={() => setActive(null)}>
          <div className="absolute inset-y-0 left-1/2 w-px bg-neutral-400" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-neutral-400" />
          {dots.map((d) => {
            const on = d.id === (active ?? highlight);
            const side: Side = placed.get(d.id)?.side ?? (x(d.attack) > 60 ? "left" : "right");
            const tag = placed.has(d.id);
            return (
              <Link key={d.id} href={d.href} aria-label={d.read} onPointerEnter={() => setActive(d.id)} onFocus={() => setActive(d.id)} onBlur={() => setActive(null)}
                className="group absolute flex size-6 -translate-1/2 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-neutral-900" style={{ left: `${x(d.attack)}%`, top: `${y(d.concede)}%`, zIndex: on ? 2 : 1 }}>
                <span className={`rounded-full ring-2 ring-white ${on ? "size-3.5 bg-[#257de0]" : "size-2.5 bg-neutral-900"}`} />
                {(tag || on) && (
                  <span className={`pointer-events-none absolute whitespace-nowrap rounded-sm bg-white/85 px-0.5 text-xs leading-4 ${on ? "font-bold text-neutral-900" : "text-neutral-600"} ${SIDE[side]}`}>
                    {d.short}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs uppercase tracking-wide">
          <span>{corners[2]}</span>
          <span className="text-right">{corners[3]}</span>
        </div>
        <p className="mt-2 flex justify-between gap-4">
          <span>← {axisX[0]}</span>
          <span className="text-right">{axisX[1]} →</span>
        </p>
        <p className="flex justify-between gap-4">
          <span>↑ {axisY[0]}</span>
          <span className="text-right">↓ {axisY[1]}</span>
        </p>
      </div>
      <div>{children}</div>
      </div>
    </div>
  );
}
