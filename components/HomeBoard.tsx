"use client";

import Link from "@/components/Link";
import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { BoardRow } from "@/components/BoardRow";
import { crest } from "@/components/Crest";
import { useFavourite } from "@/components/Favourite";
import { HideScores } from "@/components/HideScores";
import { LiveDot, useLiveAll } from "@/components/Live";
import { useNow } from "@/components/useNow";
import { addDays, byTime, comingUp, countOn, lateNight, mergeBoards, monthOf, monthPath, monthsOf, nextBusy, playingNow, readMonth, type SeasonDays } from "@/lib/board";
import { boardFor, countdown, dayIn, dayStrip, HOME_TEXT, opensPeek, PEEK_SLOT, trimBoard, worthWatching, type BoardFilter, type BoardGroup, type BoardMatch, type BoardState } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";
import { liveView } from "@/lib/live";

const HOME_ZONE = "Asia/Ho_Chi_Minh";
/** Chỉ tải khi có người bấm một trận, hay mở lịch tháng. */
const MatchPeek = lazy(() => import("@/components/MatchPeek").then((x) => ({ default: x.MatchPeek })));
const SeasonCalendar = lazy(() => import("@/components/SeasonCalendar").then((x) => ({ default: x.SeasonCalendar })));
const never = () => () => {};
/** Ngày cuối tuần có hơn ba mươi trận: hiện chừng này trước, phần còn lại mở bằng một nút. */
const FIRST = 14;
/** Dải ngày: mấy ngày trước và sau ngày đang xem. */
const BEFORE = 3, AFTER = 4;
type View = BoardFilter | "big";
const TOOL = "flex min-h-11 items-center gap-1.5 shrink-0 whitespace-nowrap rounded-full border border-neutral-300 px-2.5 text-sm font-semibold hover:border-accent hover:text-accent aria-pressed:border-accent aria-pressed:text-accent";
const STEP = "grid size-11 shrink-0 place-items-center rounded-xl hover:bg-neutral-100 disabled:opacity-30";

/** Lịch các tháng đã tải, theo tháng. "failed": mất mạng hay tệp hỏng, người xem bấm để thử lại. */
function useMonths(locale: Locale, month: string | null) {
  const [got, setGot] = useState<ReadonlyMap<string, BoardGroup[] | "failed">>(new Map());
  const have = month === null || got.has(month);
  useEffect(() => {
    if (have || month === null) return;
    const stop = new AbortController();
    const put = (x: BoardGroup[] | "failed") => { if (!stop.signal.aborted) setGot((old) => new Map(old).set(month, x)); };
    fetch(monthPath(locale, month), { signal: stop.signal }).then(async (r) => put((r.ok ? readMonth(await r.json()) : null) ?? "failed")).catch(() => put("failed"));
    return () => stop.abort();
  }, [have, locale, month]);
  return { got, retry: () => setGot((old) => { const next = new Map(old); for (const [k, v] of old) if (v === "failed") next.delete(k); return next; }) };
}

/**
 * Tâm trang chủ: lịch cả mùa của mọi giải. Trang dựng sẵn mang vài ngày quanh hôm nay (`groups`), ngày khác thì tải tệp của tháng đó.
 * Máy chủ vẽ theo giờ Việt Nam, rồi trình duyệt đổi sang giờ người xem. `days`: số trận từng ngày của cả mùa.
 */
export function HomeBoard({ groups: near, days, today, locale }: { groups: BoardGroup[]; days: SeasonDays | null; today: string; locale: Locale }) {
  const text = HOME_TEXT[locale];
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE, () => HOME_ZONE);
  const now = useSyncExternalStore(never, () => dayIn(new Date().toISOString(), Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE), () => today);
  const [picked, setPicked] = useState<string | null>(null);
  const [picking, setFilter] = useState<View>("all");
  const [open, setOpen] = useState(false);
  const [timed, setTimed] = useState(false);
  const [month, setMonth] = useState(false);
  const [peek, setPeek] = useState<{ id: number; slot: HTMLElement } | null>(null);
  useEffect(() => {
    if (!peek) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPeek(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peek]);
  const mine = useFavourite();
  const clockNow = useNow();
  // Phần dựng sẵn đủ từ ba ngày trước tới bốn ngày sau ngày dựng trang.
  const built = (d: string) => d >= addDays(today, -BEFORE) && d <= addDays(today, AFTER);
  const nearBusy = useMemo(() => new Set(near.flatMap((g) => g.matches.map((m) => (m.confirmed ? dayIn(m.iso, zone) : m.iso.slice(0, 10))))), [near, zone]);
  const busy = (d: string) => (built(d) ? nearBusy.has(d) : countOn(days, d) > 0);
  const around = dayStrip(now, BEFORE, AFTER);
  // Hôm nay không có trận thì mở sẵn ngày có trận gần nhất: ưu tiên ngày sắp tới, rồi mới tới ngày đã qua.
  const day = picked ?? [now, ...around.filter((d) => d > now), ...around.filter((d) => d < now).reverse()].find(busy) ?? now;
  const strip = around.includes(day) ? around : dayStrip(day, BEFORE, AFTER);
  // Ngày ngoài mùa không có tệp tháng: đừng hỏi một tệp không tồn tại.
  const want = built(day) || !monthsOf(days).includes(monthOf(day)) ? null : monthOf(day);
  const { got, retry } = useMonths(locale, want);
  const far = want === null ? undefined : got.get(want);
  const groups = useMemo(() => mergeBoards([near, ...[...got.values()].filter((x) => x !== "failed")]), [near, got]);
  const looking = peek && groups.flatMap((g) => g.matches.map((m) => ({ m, league: g.name }))).find((x) => x.m.id === peek.id);
  /** Màn hình rộng: bấm lần đầu mở xem nhanh ở cột phải, bấm lại đúng trận đó thì sang trang trận. */
  const onPick = (e: MouseEvent, id: number) => {
    const slot = document.getElementById(PEEK_SLOT);
    if (!slot || peek?.id === id || !opensPeek(e) || !window.matchMedia("(min-width: 80rem)").matches) return;
    e.preventDefault();
    slot.scrollTop = 0;
    setPeek({ id, slot });
  };
  // Chỉ phần dựng sẵn mới có trận của hôm nay, nên chỉ theo dõi phần đó.
  const all = useMemo(() => near.flatMap((g) => g.matches), [near]);
  const latest = useLiveAll(all);
  const states = new Map([...latest].flatMap(([id, m]): [number, BoardState][] => { const v = liveView(m); return v ? [[id, v.kind === "done" ? "done" : "live"]] : []; }));
  const playing = playingNow(near, states), playingCount = playing.reduce((n, g) => n + g.matches.length, 0);
  const worth = (list: BoardGroup[]) => list.map((g) => ({ ...g, matches: g.matches.filter((m) => worthWatching(m) && states.get(m.id) !== "done") })).filter((g) => g.matches.length > 0);
  const everything = boardFor(groups, day, zone, "all", states), night = day >= now ? lateNight(groups, day, zone, "all", states) : [];
  const bigCount = [...worth(everything), ...worth(night)].reduce((n, g) => n + g.matches.length, 0);
  // Trận đáng xem cuối cùng vừa xong, hay đổi sang ngày không có: nút biến mất thì quay về "Tất cả" thay vì để lại một danh sách trống.
  const filter: View = picking === "big" && bigCount === 0 ? "all" : picking;
  const ofDay = filter === "live" ? playing : filter === "big" ? worth(everything) : boardFor(groups, day, zone, filter, states);
  // Trận bắt đầu tối qua mà còn đang đá vẫn phải thấy khi đồng hồ đã sang ngày mới.
  const since = day === now && filter === "all" ? playing.map((g) => ({ ...g, matches: g.matches.filter((m) => dayIn(m.iso, zone) < now) })).filter((g) => g.matches.length > 0) : [];
  const late = filter === "live" ? [] : filter === "big" ? worth(night) : filter === "all" ? night : lateNight(day >= now ? groups : [], day, zone, filter, states);
  const clock = (m: BoardMatch) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(m.iso));
  const league = useMemo(() => new Map(groups.flatMap((g) => g.matches.map((m) => [m.id, g.name]))), [groups]);
  const lay = (list: BoardGroup[]) => (timed ? byTime(list, clock, text.tbc) : list);
  const { shown, rest } = trimBoard(lay(ofDay), open ? Infinity : FIRST);
  const soon = filter === "live" && playingCount === 0 && clockNow !== null ? comingUp(near, clockNow, states) : [];
  const nameOf = (d: string, weekday: "long" | "short" = "long") => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", weekday, day: "numeric", month: locale === "vi" ? "numeric" : "long" }).format(new Date(`${d}T00:00:00Z`));
  const total = [...everything, ...night].reduce((n, g) => n + g.matches.length, 0);
  const back = nextBusy(days, day, -1), ahead = nextBusy(days, day, 1);
  const go = (d: string) => { setPicked(d); setOpen(false); if (picking === "live") setFilter("all"); };
  const chip = (value: View, label: string, n?: number) => (
    <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setOpen(false); }}
      className="group flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-sm sm:px-4 font-semibold aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white">
      {value === "live" && <span aria-hidden="true" className={`size-2 rounded-full ${n ? "pulse-dot bg-accent group-aria-pressed:bg-current" : "bg-neutral-400"}`} />}{label}{n ? <span className="tabular-nums">{n}</span> : null}
    </button>
  );
  const row = (m: BoardMatch, withLeague: boolean) => {
    const inside = <BoardRow m={m} locale={locale} time={clock(m)} clockNow={clockNow} league={withLeague ? league.get(m.id) : undefined} />;
    return (
      <li key={m.id} className={`border-b border-neutral-200 last:border-b-0 ${mine && (m.home.slug === mine || m.away.slug === mine) ? "shadow-[inset_3px_0_0_var(--c-accent)]" : ""}`}>
        {m.href ? <Link href={m.href} onClick={(e) => onPick(e, m.id)} className={`block px-4 py-3 hover:bg-neutral-50 ${peek?.id === m.id ? "xl:bg-neutral-100" : ""}`}>{inside}</Link> : <div className="px-4 py-3">{inside}</div>}
      </li>
    );
  };
  const list = (shownGroups: BoardGroup[]) => shownGroups.map((g) => (
    <div key={g.key}>
      <h3 className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 font-sans font-bold">
        {g.emblem && crest({ crest: g.emblem }, "md", true)}
        {g.href ? <Link href={g.href} className="hover:underline">{g.name}</Link> : <span className="tabular-nums">{g.name}</span>}
        <span className="ml-auto text-xs font-normal text-neutral-600">{text.count(g.total ?? g.matches.length)}</span>
      </h3>
      <ul>{g.matches.map((m) => row(m, !g.href))}</ul>
    </div>
  ));
  const band = (label: string, hot = false) => <p className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-100 px-4 py-2 text-sm font-bold">{hot && <LiveDot />}{label}</p>;
  return (
    <section aria-labelledby="lich" className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-card">
      <div className="flex items-center gap-1 pt-2 pr-2 pl-4">
        <h2 id="lich" className="mr-auto text-xl font-bold">{text.board}</h2>
        {day !== now && <button type="button" onClick={() => { go(now); setMonth(false); }} className="min-h-11 px-2 text-sm font-semibold text-accent hover:underline">{text.back}</button>}
        {days && <>
          <button type="button" aria-label={text.prevDay} title={text.prevDay} disabled={!back} onClick={() => go(back!)} className={STEP}>‹</button>
          <button type="button" aria-label={month ? text.closeCalendar : text.calendar} title={month ? text.closeCalendar : text.calendar} aria-expanded={month} onClick={() => setMonth(!month)} className={`${STEP} aria-expanded:bg-accent aria-expanded:text-white`}>
            <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="2.5" y="4" width="15" height="13.5" rx="2.5" /><path d="M2.5 8.5h15M6.5 2v3.5M13.5 2v3.5" /></svg>
          </button>
          <button type="button" aria-label={text.nextDay} title={text.nextDay} disabled={!ahead} onClick={() => go(ahead!)} className={STEP}>›</button>
        </>}
      </div>
      {month && days && <Suspense fallback={<p className="px-4 py-6 text-center text-sm text-neutral-600">{text.loading}</p>}><SeasonCalendar days={days} picked={day} today={now} locale={locale} onPick={(d) => { go(d); setMonth(false); }} /></Suspense>}
      <div className="flex gap-1 overflow-x-auto px-3 py-3 [scrollbar-width:none]">
        {strip.map((d) => {
          const date = new Date(`${d}T00:00:00Z`);
          return (
            <button key={d} type="button" aria-pressed={d === day} onClick={() => go(d)}
              className="min-h-16 min-w-14 flex-1 rounded-xl px-2 text-center text-neutral-600 hover:bg-neutral-100 aria-pressed:bg-accent aria-pressed:text-white">
              <span className="block text-xs font-semibold">{d === now ? text.today : text.days[date.getUTCDay()]}</span>
              <span className="block font-display font-semibold tabular-nums">{`${date.getUTCDate()}/${date.getUTCMonth() + 1}`}</span>
              <span aria-hidden="true" className={`mx-auto mt-1 block size-1.5 rounded-full ${busy(d) ? "bg-current opacity-70" : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>
      <div className="flex gap-1.5 overflow-x-auto px-4 pt-0.5 [scrollbar-width:none] sm:gap-2">{chip("all", text.filterAll)}{chip("live", text.filterLive, playingCount)}{chip("next", text.filterNext)}{chip("done", text.filterDone)}{bigCount > 0 && chip("big", text.filterBig, bigCount)}</div>
      <div className="flex items-center gap-1.5 border-b border-neutral-200 px-4 py-2.5">
        <p className="mr-auto min-w-0 text-sm text-neutral-600" aria-live="polite">{filter === "live" ? text.playing : <><span className="inline-block font-semibold text-neutral-900 first-letter:uppercase">{nameOf(day)}</span>{total > 0 && <> <span className="whitespace-nowrap">· {text.count(total)}</span></>}</>}</p>
        <button type="button" aria-pressed={timed} onClick={() => { setTimed(!timed); setOpen(false); }} className={TOOL}>{text.byTime}</button>
        <HideScores label={text.hide} note={text.hideNote} className={TOOL} />
      </div>
      {far === "failed" && filter !== "live"
        ? <p className="px-4 py-10 text-center text-neutral-600">{text.failed} <button type="button" onClick={retry} className="min-h-11 font-semibold text-accent underline">{text.retry}</button></p>
        : want !== null && !far && filter !== "live" ? <p className="px-4 py-10 text-center text-neutral-600">{text.loading}</p>
        : <>
          {since.length > 0 && <>{band(text.playing, true)}{list(since)}</>}
          {filter === "live" && playingCount === 0 && <p className="px-4 pt-8 pb-5 text-center text-neutral-600">{text.idle}</p>}
          {soon.length > 0 && <>{band(`${text.soon} · ${(countdown(Date.parse(soon[0]!.m.iso) - clockNow!, locale) ?? "").toLowerCase()}`)}<ul>{soon.map(({ m }) => row(m, true))}</ul></>}
          {filter !== "live" && shown.length === 0 && since.length === 0 && late.length === 0 && <p className="px-4 py-10 text-center text-neutral-600">{filter === "all" ? text.empty : text.emptyFilter}</p>}
          {list(shown)}
          {rest > 0 && <button type="button" onClick={() => setOpen(true)} className="min-h-12 w-full border-t border-neutral-200 font-semibold hover:bg-neutral-50 hover:text-accent">{text.showMore(rest)}</button>}
          {late.length > 0 && <div className="border-t border-neutral-200">{band(text.late(nameOf(addDays(day, 1))))}{list(lay(late))}</div>}
        </>}
      <p className="border-t border-neutral-200 px-4 py-2.5 text-xs text-neutral-600">{text.delay}</p>
      {peek && looking && createPortal(<Suspense fallback={null}><MatchPeek key={peek.id} m={looking.m} league={looking.league} time={clock(looking.m)} locale={locale} onClose={() => setPeek(null)} /></Suspense>, peek.slot)}
    </section>
  );
}
