"use client";

import { crest } from "@/components/Crest";
import { LiveDot, useLiveMatch } from "@/components/Live";
import { flashOf, groupOn, minuteNow } from "@/lib/board";
import { HOME_TEXT, isEven, PLAYING, verdict, type BoardMatch } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";
import { LIVE_TEXT, liveView, type KeyEvent } from "@/lib/live";

const Ball = () => <svg aria-hidden="true" viewBox="0 0 12 12" className="size-2.5 shrink-0"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="m6 3.6 2.2 1.6-.8 2.6H4.6l-.8-2.6z" fill="currentColor" /></svg>;
const Card = () => <span aria-hidden="true" className="h-3 w-2 shrink-0 rounded-[2px] bg-red-600" />;

/** Người ghi bàn và thẻ đỏ của một đội. Một người ghi nhiều bàn thì gộp các phút vào một dòng. */
function Key({ list, locale, end }: { list: KeyEvent[]; locale: Locale; end: boolean }) {
  const text = HOME_TEXT[locale];
  const lines = groupOn(list, (e) => `${e.t === "red" ? "r" : "g"}${e.n ?? ""}`);
  return (
    <span className={`flex min-w-0 flex-wrap gap-x-2.5 gap-y-0.5 ${end ? "justify-end text-right" : ""}`}>
      {[...lines].map(([k, es]) => (
        <span key={k} className="inline-flex items-center gap-1">
          {es[0]!.t === "red" ? <><Card /><span className="sr-only">{text.redCard}: </span></> : <Ball />}
          {es[0]!.n} {es.map((e) => `${e.m}${e.t === "own" ? ` (${text.ownGoal})` : e.t === "penalty" ? ` (${text.pen})` : ""}`).join(", ")}
        </span>
      ))}
    </span>
  );
}

/** Một trận trên lịch: huy hiệu, tỉ số và phút thi đấu (tự cập nhật khi đang đá), người ghi bàn, xác suất đã khoá. Mọi chỗ lộ kết quả phải mang `score-real` để nút "Ẩn tỉ số" che được. */
export function BoardRow({ m, locale, time, clockNow, league }: { m: BoardMatch; locale: Locale; time: string; clockNow: number | null; /** Ghi tên giải khi danh sách không xếp theo giải. */ league?: string | undefined }) {
  const text = HOME_TEXT[locale];
  const got = useLiveMatch({ id: m.id, iso: m.iso, confirmed: m.confirmed, done: m.done }), live = liveView(got);
  const score = live?.score ?? m.score, over = m.done || live?.kind === "done", playing = live !== null && !over;
  const side = (t: BoardMatch["home"], end: boolean) => (
    <span className={`flex min-w-0 flex-col items-center gap-1 text-center sm:gap-2 ${end ? "sm:flex-row-reverse sm:text-right" : "sm:flex-row sm:text-left"}`}>
      {crest(t, "md")}
      {/* Điện thoại: huy hiệu trên, tên dưới, để tên dài một từ (Wolverhampton) không bị cắt hay ngắt giữa chữ. */}
      <span className="line-clamp-2 text-[13px] leading-tight font-semibold tracking-tight break-words sm:text-base sm:tracking-normal">{t.name}</span>
    </span>
  );
  const pct = m.p?.map((x) => Math.round(x * 100)) as [number, number, number] | undefined;
  const told = m.p && over && score ? verdict(m.p, score) : null;
  const since = clockNow === null || !m.confirmed || m.done || m.off || live || score ? -1 : clockNow - Date.parse(m.iso);
  const flash = playing && clockNow !== null ? flashOf(got?.moments, clockNow) : null;
  const minute = live?.kind === "playing" && got?.clock && clockNow !== null ? minuteNow(got.clock.m, got.clock.at, clockNow) : null;
  const key = score ? got?.key ?? [] : [], clash = !over && m.clash && m.home.rank && m.away.rank ? text.clash[m.clash](m.home.rank, m.away.rank) : null;
  const tbc = !m.confirmed && !score && !m.off;
  return (
    <>
      {league && <span className="mb-1.5 block text-center text-xs text-neutral-600">{league}</span>}
      <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
        {side(m.home, true)}
        <span className={`min-w-14 rounded-md border px-2 py-1 text-center font-display text-base font-semibold tabular-nums ${playing ? "border-accent bg-accent text-white" : score ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-neutral-100"}`}>
          {score ? <><span key={playing ? score.join("-") : "ft"} className={`score-real ${playing ? "score-pop" : ""}`}>{score[0]}–{score[1]}</span><span className="score-mask">?–?</span></> : m.confirmed && !m.off ? time : "—"}
        </span>
        {side(m.away, false)}
      </span>
      {(pct || score || live || clash || m.off || tbc || since >= 0) && (
        <span className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-neutral-600">
          {since >= 0 && <span className="flex items-center gap-1.5 font-semibold text-neutral-900">{since < PLAYING && <LiveDot />}{since < PLAYING ? text.started : text.waiting}</span>}
          {playing
            ? <span className="flex items-center gap-1.5 font-semibold text-neutral-900"><LiveDot />{minute ? <><span className="sr-only">{LIVE_TEXT[locale].playing}, {text.minute} </span><span className="tabular-nums">{minute}</span></> : LIVE_TEXT[locale][live.kind]}</span>
            : over && <span className="font-semibold">{text.full}</span>}
          {flash && <span className="score-real rounded bg-accent px-1.5 py-0.5 font-bold text-white">{flash.kind === "goal" ? `${text.goal} ${flash.side ? m.away.name : m.home.name}` : text.voided}</span>}
          {m.off && !over && <span className="font-semibold">{text.off}</span>}
          {tbc && <span>{text.tbc}</span>}
          {clash && <span className="font-semibold text-neutral-900">{clash}</span>}
          {pct && (
            <span className="flex flex-wrap items-center justify-center gap-x-2">
              <span className={`font-bold whitespace-nowrap ${told && !told.hit ? "text-neutral-600" : "text-accent"}`}>{told ? <><span className="score-real">{told.hit ? `✓ ${text.right}` : `✕ ${text.wrong}`}</span><span className="score-mask">{text.model}</span></> : isEven(m) ? `${text.model}: ${text.even}` : text.model}</span>
              <span role="img" aria-label={text.locked(...pct)} className="flex h-1.5 w-24 gap-0.5 overflow-hidden rounded-full sm:w-36">
                <span className="bg-accent" style={{ width: `${pct[0]}%` }} />
                <span className="bg-neutral-400" style={{ width: `${pct[1]}%` }} />
                <span className="bg-neutral-900" style={{ width: `${pct[2]}%` }} />
              </span>
              <span aria-hidden="true" className="tabular-nums">
                {pct.map((n, i) => <span key={i}>{i > 0 && " · "}<span className={told?.outcome === i ? "told font-bold text-neutral-900 underline underline-offset-2" : ""}>{n}</span></span>)}
              </span>
            </span>
          )}
        </span>
      )}
      {key.length > 0 && (
        <span className="score-real mt-1.5 grid grid-cols-2 gap-x-8 text-xs text-neutral-600">
          <Key list={key.filter((e) => e.s === 0)} locale={locale} end /><Key list={key.filter((e) => e.s === 1)} locale={locale} end={false} />
        </span>
      )}
    </>
  );
}
