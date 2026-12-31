"use client";

import Link from "@/components/Link";
import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { crest } from "@/components/Crest";
import { LiveDot, useLive, useLiveAll } from "@/components/Live";
import type { Locale } from "@/lib/i18n";
import { useFavourite } from "@/components/Favourite";
import { useNow } from "@/components/useNow";
import { boardFor, dayIn, dayStrip, HOME_TEXT, opensPeek, PEEK_SLOT, PLAYING, trimBoard, verdict, type BoardFilter, type BoardGroup, type BoardMatch, type BoardState } from "@/lib/home-text";
import { LIVE_TEXT, liveView } from "@/lib/live";

const HOME_ZONE = "Asia/Ho_Chi_Minh";
/** Chỉ tải khi có người bấm một trận. */
const MatchPeek = lazy(() => import("@/components/MatchPeek").then((x) => ({ default: x.MatchPeek })));
const never = () => () => {};
/** Ngày cuối tuần có hơn ba mươi trận: hiện chừng này trước, phần còn lại mở bằng một nút. */
const FIRST = 9;

/** Một trận trên lịch: huy hiệu, tỉ số (tự cập nhật khi đang đá), xác suất đã khoá. */
function Row({ m, locale, time, clockNow }: { m: BoardMatch; locale: Locale; time: string; clockNow: number | null }) {
  const text = HOME_TEXT[locale];
  const live = useLive({ id: m.id, iso: m.iso, confirmed: m.confirmed, done: m.done });
  const score = live?.score ?? m.score;
  const side = (t: BoardMatch["home"], end: boolean) => (
    <span className={`flex min-w-0 flex-col items-center gap-1 text-center sm:gap-2 ${end ? "sm:flex-row-reverse sm:text-right" : "sm:flex-row sm:text-left"}`}>
      {crest(t, "md")}
      {/* Điện thoại: huy hiệu trên, tên dưới, để tên dài một từ (Wolverhampton) không bị cắt hay ngắt giữa chữ. */}
      <span className="line-clamp-2 text-[13px] leading-tight font-semibold tracking-tight break-words sm:text-base sm:tracking-normal">{t.name}</span>
    </span>
  );
  const pct = m.p?.map((x) => Math.round(x * 100)) as [number, number, number] | undefined;
  const over = m.done || live?.kind === "done";
  const told = m.p && over && score ? verdict(m.p, score) : null;
  const since = clockNow === null || !m.confirmed || m.done || live || score ? -1 : clockNow - Date.parse(m.iso);
  return (
    <>
      <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
        {side(m.home, true)}
        <span className={`min-w-14 rounded-md border px-2 py-1 text-center font-display text-base font-semibold tabular-nums ${score ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-neutral-100"}`}>
          {score ? `${score[0]}–${score[1]}` : m.confirmed ? time : "—"}
        </span>
        {side(m.away, false)}
      </span>
      {(pct || score || live || !m.confirmed || since >= 0) && (
        <span className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-neutral-600">
          {since >= 0 && <span className="flex items-center gap-1.5 font-semibold text-neutral-900">{since < PLAYING && <LiveDot />}{since < PLAYING ? text.started : text.waiting}</span>}
          {live
            ? <span className="flex items-center gap-1.5 font-semibold text-neutral-900">{live.kind !== "done" && <LiveDot />}{live.kind === "done" ? text.full : LIVE_TEXT[locale][live.kind]}</span>
            : m.done && <span className="font-semibold">{text.full}</span>}
          {!m.confirmed && !score && <span>{text.tbc}</span>}
          {pct && (
            <>
              <span className={`font-bold whitespace-nowrap ${told && !told.hit ? "text-neutral-600" : "text-accent"}`}>{told ? (told.hit ? `✓ ${text.right}` : `✕ ${text.wrong}`) : text.model}</span>
              <span role="img" aria-label={text.locked(...pct)} className="flex h-1.5 w-24 gap-0.5 overflow-hidden rounded-full sm:w-36">
                <span className="bg-accent" style={{ width: `${pct[0]}%` }} />
                <span className="bg-neutral-400" style={{ width: `${pct[1]}%` }} />
                <span className="bg-neutral-900" style={{ width: `${pct[2]}%` }} />
              </span>
              <span aria-hidden="true" className="tabular-nums">
                {pct.map((n, i) => <span key={i}>{i > 0 && " · "}<span className={told?.outcome === i ? "font-bold text-neutral-900 underline underline-offset-2" : ""}>{n}</span></span>)}
              </span>
            </>
          )}
        </span>
      )}
    </>
  );
}

/** Tâm trang chủ: dải ngày, bộ lọc và trận của mọi giải theo từng ngày. Máy chủ vẽ theo giờ Việt Nam, rồi trình duyệt đổi sang giờ người xem. */
export function HomeBoard({ groups, today, locale }: { groups: BoardGroup[]; today: string; locale: Locale }) {
  const text = HOME_TEXT[locale];
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE, () => HOME_ZONE);
  const now = useSyncExternalStore(never, () => dayIn(new Date().toISOString(), Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE), () => today);
  const [picked, setPicked] = useState<string | null>(null);
  const [picking, setFilter] = useState<BoardFilter>("all");
  const [open, setOpen] = useState(false);
  const [peek, setPeek] = useState<{ id: number; slot: HTMLElement } | null>(null);
  useEffect(() => {
    if (!peek) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPeek(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peek]);
  const looking = peek && groups.flatMap((g) => g.matches.map((m) => ({ m, league: g.name }))).find((x) => x.m.id === peek.id);
  /** Màn hình rộng: bấm lần đầu mở xem nhanh ở cột phải, bấm lại đúng trận đó thì sang trang trận. */
  const onPick = (e: MouseEvent, id: number) => {
    const slot = document.getElementById(PEEK_SLOT);
    if (!slot || peek?.id === id || !opensPeek(e) || !window.matchMedia("(min-width: 80rem)").matches) return;
    e.preventDefault();
    slot.scrollTop = 0;
    setPeek({ id, slot });
  };
  const mine = useFavourite();
  const clockNow = useNow();
  const strip = dayStrip(now);
  const busy = new Set(strip.filter((d) => boardFor(groups, d, zone, "all").length > 0));
  // Hôm nay không có trận thì mở sẵn ngày có trận gần nhất: ưu tiên ngày sắp tới, rồi mới tới ngày đã qua.
  const day = picked ?? [now, ...strip.filter((d) => d > now), ...strip.filter((d) => d < now).reverse()].find((d) => busy.has(d)) ?? now;
  const all = useMemo(() => groups.flatMap((g) => g.matches), [groups]);
  const latest = useLiveAll(all);
  const states = new Map([...latest].flatMap(([id, m]): [number, BoardState][] => { const v = liveView(m); return v ? [[id, v.kind === "done" ? "done" : "live"]] : []; }));
  const playing = boardFor(groups, day, zone, "live", states).reduce((n, g) => n + g.matches.length, 0);
  // Trận cuối vừa xong thì nút "Đang đá" biến mất: quay về "Tất cả" thay vì để lại một danh sách trống.
  const filter = picking === "live" && playing === 0 ? "all" : picking;
  const { shown, rest } = trimBoard(boardFor(groups, day, zone, filter, states), open ? Infinity : FIRST);
  const clock = (m: BoardMatch) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(m.iso));
  const chip = (value: BoardFilter, label: string) => (
    <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
      className="group flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-sm sm:px-4 font-semibold aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white">
      {value === "live" && <span aria-hidden="true" className="pulse-dot size-2 rounded-full bg-accent group-aria-pressed:bg-current" />}{label}
    </button>
  );
  return (
    <section aria-labelledby="lich" className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-card">
      <h2 id="lich" className="px-4 pt-4 text-xl font-bold">{text.board}</h2>
      <div className="flex gap-1 overflow-x-auto px-3 py-3 [scrollbar-width:none]">
        {strip.map((d) => {
          const date = new Date(`${d}T00:00:00Z`);
          return (
            <button key={d} type="button" aria-pressed={d === day} onClick={() => { setPicked(d); setOpen(false); }}
              className="min-h-16 min-w-14 flex-1 rounded-xl px-2 text-center text-neutral-600 hover:bg-neutral-100 aria-pressed:bg-accent aria-pressed:text-white">
              <span className="block text-xs font-semibold">{d === now ? text.today : text.days[date.getUTCDay()]}</span>
              <span className="block font-display font-semibold tabular-nums">{`${date.getUTCDate()}/${date.getUTCMonth() + 1}`}</span>
              <span aria-hidden="true" className={`mx-auto mt-1 block size-1.5 rounded-full ${busy.has(d) ? "bg-current opacity-70" : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>
      <div className="flex gap-1.5 overflow-x-auto border-b border-neutral-200 px-4 pt-0.5 pb-3 [scrollbar-width:none] sm:gap-2">{chip("all", text.filterAll)}{playing > 0 && chip("live", text.filterLive(playing))}{chip("next", text.filterNext)}{chip("done", text.filterDone)}</div>
      {shown.length === 0 && <p className="px-4 py-10 text-center text-neutral-600">{filter === "all" ? text.empty : text.emptyFilter}</p>}
      {shown.map((g) => (
        <div key={g.key}>
          <h3 className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 font-sans font-bold">
            {crest({ crest: g.emblem }, "md", true)}
            <Link href={g.href} className="hover:underline">{g.name}</Link>
            <span className="ml-auto text-xs font-normal text-neutral-600">{text.count(g.matches.length)}</span>
          </h3>
          <ul>
            {g.matches.map((m) => (
              <li key={m.id} className={`border-b border-neutral-200 last:border-b-0 ${mine && (m.home.slug === mine || m.away.slug === mine) ? "shadow-[inset_3px_0_0_var(--c-accent)]" : ""}`}>
                {m.href ? <Link href={m.href} onClick={(e) => onPick(e, m.id)} className={`block px-4 py-3 hover:bg-neutral-50 ${peek?.id === m.id ? "xl:bg-neutral-100" : ""}`}><Row m={m} locale={locale} time={clock(m)} clockNow={clockNow} /></Link> : <div className="px-4 py-3"><Row m={m} locale={locale} time={clock(m)} clockNow={clockNow} /></div>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {rest > 0 && <button type="button" onClick={() => setOpen(true)} className="min-h-12 w-full border-t border-neutral-200 font-semibold hover:bg-neutral-50 hover:text-accent">{text.showMore(rest)}</button>}
      <p className="border-t border-neutral-200 px-4 py-2.5 text-xs text-neutral-600">{text.delay}</p>
      {peek && looking && createPortal(<Suspense fallback={null}><MatchPeek key={peek.id} m={looking.m} league={looking.league} time={clock(looking.m)} locale={locale} onClose={() => setPeek(null)} /></Suspense>, peek.slot)}
    </section>
  );
}
