"use client";

import type { CSSProperties, ReactNode } from "react";
import { LiveDot, useLiveMatch, type LiveOf } from "@/components/Live";
import { useZone } from "@/components/LocalTime";
import { useNow } from "@/components/useNow";
import type { Locale } from "@/lib/i18n";
import { LIVE_TEXT } from "@/lib/live";
import { buildTimeline, freshGoal, steps, TIMELINE_TEXT, type Moment, type Timeline as Line, type TimelineEvent } from "@/lib/timeline";

type Side = { name: string; crest: ReactNode };
const SPARKS = Array.from({ length: 14 }, (_, i) => i);
/** Nửa trên là chủ nhà, nửa dưới là đội khách; mỗi bàn một bậc. Đơn vị: phần trăm chiều cao. */
const REACH = 36;

function Ball({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.5" /><path d="m12 7.5 4.3 3.1-1.6 5H9.3l-1.6-5zM12 7.5V2.6M16.3 10.6l4.8-1.4M14.7 15.6l2.9 4M9.3 15.6l-2.9 4M7.7 10.6 2.9 9.2" />
    </svg>
  );
}

function Chart({ line, time, text }: { line: Line; time: (iso: string) => string; text: (typeof TIMELINE_TEXT)[Locale] }) {
  const most = Math.max(3, ...line.events.flatMap((e) => e.score));
  const left = (x: number) => (x / line.span) * 100, top = (side: 0 | 1, goals: number) => 50 + (side === 0 ? -1 : 1) * (goals / most) * REACH;
  const area = (side: 0 | 1) => `M0 50 ${steps(line, side).map(([x, g]) => `L${left(x)} ${top(side, g)}`).join(" ")} L${left(line.upTo)} 50Z`;
  const edge = (side: 0 | 1) => `M${steps(line, side).map(([x, g]) => `${left(x)} ${top(side, g)}`).join(" L")}`;
  const goals = line.events.filter((e) => e.kind === "goal");
  const end = line.events.find((e) => e.kind === "end");
  return (
    <div aria-hidden="true" className="tl-track relative mt-4 h-52 select-none sm:h-60">
      {line.breaks.map((b) => (
        <span key={b.from} className="tl-break absolute inset-y-3 overflow-hidden rounded-md pt-1 text-center text-[0.65rem] font-bold text-neutral-600" style={{ left: `${left(b.from)}%`, width: `${Math.max(1.5, left(b.to - b.from))}%` }}>{left(b.to - b.from) > 8 && text.ht}</span>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="tl-draw absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id="tl-home" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c-ink)" stopOpacity="0.5" /><stop offset="1" stopColor="var(--c-ink)" stopOpacity="0.04" /></linearGradient>
          <linearGradient id="tl-away" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="var(--c-data)" stopOpacity="0.6" /><stop offset="1" stopColor="var(--c-data)" stopOpacity="0.05" /></linearGradient>
        </defs>
        <path d={area(0)} fill="url(#tl-home)" /><path d={area(1)} fill="url(#tl-away)" />
        <path d={edge(0)} fill="none" stroke="var(--c-ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" /><path d={edge(1)} fill="none" stroke="var(--c-data)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute inset-x-0 top-1/2 h-px bg-neutral-300" />
      <span className="tl-bar absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-linear-to-r from-neutral-400 to-accent" style={{ width: `${left(line.upTo)}%` }} />
      {goals.flatMap((e) => ([0, 1] as const).filter((side) => e.add[side] > 0).map((side) => (
        <span key={`${e.iso}${side}`} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: `clamp(1.75rem, ${left(e.x)}%, calc(100% - 1.75rem))`, top: `${top(side, e.score[side])}%` }}>
          <span className={`tl-goal relative flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-bold whitespace-nowrap tabular-nums shadow-card ${side === 0 ? "bg-neutral-900 text-page" : "bg-data text-page"}`} style={{ "--wait": `${0.25 + (e.x / line.span) * 0.9}s` } as CSSProperties}>
            <Ball className="size-3.5" />{e.score[0]}–{e.score[1]}
          </span>
        </span>
      )))}
      {!line.over && (
        <span className="absolute inset-y-2 w-px -translate-x-1/2 bg-accent" style={{ left: `${left(line.upTo)}%` }}>
          <span className="tl-now absolute top-1/2 left-1/2 size-3 -translate-1/2 rounded-full bg-accent" />
        </span>
      )}
      <span className="absolute bottom-0 left-0 text-[0.7rem] text-neutral-600 tabular-nums">{text.kickoff} {time(line.events[0]!.iso)}</span>
      {end && <span className="absolute right-0 bottom-0 text-[0.7rem] text-neutral-600 tabular-nums">{time(end.iso)}</span>}
    </div>
  );
}

const tone = (e: TimelineEvent) => (e.kind !== "goal" ? "bg-neutral-100 text-neutral-600" : e.add[0] > 0 ? "bg-neutral-900 text-page" : "bg-data text-page");

/**
 * Dòng thời gian của trận. `saved` là các mốc có lúc dựng trang; trận đang đá thì lấy mốc mới từ cùng lượt hỏi với ô tỉ số.
 * Chưa có mốc nào lúc trận đang đá thì không hiện gì.
 */
export function Timeline({ locale, saved, home, away, ...match }: LiveOf & { locale: Locale; saved: readonly Moment[]; home: Side; away: Side }) {
  const live = useLiveMatch(match), now = useNow(), timeZone = useZone();
  const moments = live?.moments && live.moments.length >= saved.length ? live.moments : saved;
  const line = buildTimeline(match.iso, moments, now);
  if (!line) return null;
  const text = TIMELINE_TEXT[locale], names = { home: home.name, away: away.name };
  const time = (iso: string) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const fresh = freshGoal(line, now), scorer = fresh && (fresh.add[0] > 0 && fresh.add[1] > 0 ? null : fresh.add[0] > 0 ? home : away);
  const state = line.over ? LIVE_TEXT[locale].done : LIVE_TEXT[locale][live?.status === "halftime" ? "break" : "playing"];
  return (
    <section aria-labelledby="dien-bien" className="tl-card relative mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="dien-bien" className="scroll-mt-14 text-xl font-bold">{text.title}</h2>
        <span className="flex items-center gap-2 rounded-full bg-neutral-100 px-3 py-1 text-sm font-semibold">{!line.over && <LiveDot />}{state}</span>
      </div>
      {fresh && (
        <div key={fresh.iso} className="tl-fresh relative mt-4 flex items-center gap-3 overflow-hidden rounded-xl bg-accent px-4 py-3 text-page">
          <span aria-hidden="true" className="absolute top-1/2 left-8">{SPARKS.map((i) => <i key={i} className="tl-spark" style={{ "--turn": `${(360 / SPARKS.length) * i}deg` } as CSSProperties} />)}</span>
          <Ball className="tl-spin relative size-8 shrink-0" />
          <span className="relative min-w-0"><b className="block font-display text-lg leading-tight">{text.fresh}</b><span className="block truncate text-sm font-medium">{scorer?.name ?? text.event(fresh, names)}</span></span>
          <b className="relative ml-auto font-display text-3xl tabular-nums">{fresh.score[0]}–{fresh.score[1]}</b>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm font-semibold">
        <span className="flex items-center gap-2">{home.crest}{home.name}<span aria-hidden="true" className="h-1 w-5 rounded-full bg-neutral-900" /></span>
        <span className="flex items-center gap-2"><span aria-hidden="true" className="h-1 w-5 rounded-full bg-data" />{away.name}{away.crest}</span>
      </div>
      <Chart line={line} time={time} text={text} />
      <ol className="relative mt-5 space-y-1">
        {(line.over ? line.events : line.events.toReversed()).map((e, i) => (
          <li key={`${e.kind}${e.iso}`} className="tl-row flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-neutral-50" style={{ "--wait": `${Math.min(i, 8) * 0.07}s` } as CSSProperties}>
            <span className={`grid w-14 shrink-0 place-items-center rounded-full py-1 text-sm font-bold tabular-nums ${tone(e)}`}>{e.score[0]}–{e.score[1]}</span>
            <span className={`min-w-0 flex-1 ${e.kind === "goal" ? "font-bold" : "text-neutral-700"}`}>{text.event(e, names)}</span>
            <time dateTime={e.iso} className="shrink-0 text-sm text-neutral-600 tabular-nums">{e.kind !== "start" && <span className="sr-only sm:not-sr-only">{text.recorded} </span>}{time(e.iso)}</time>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}
