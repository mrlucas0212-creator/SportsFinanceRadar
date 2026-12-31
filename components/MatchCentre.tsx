"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LiveDot, useLiveMatch, type LiveOf } from "@/components/Live";
import type { Locale } from "@/lib/i18n";
import { LIVE_TEXT } from "@/lib/live";
import { clockText, DETAIL_TEXT, detailPath, detailWindow, isGoal, matchBoard, minuteText, nameOf, parseDetail, pitchSpots, shirtName, STATS, type Board, type BoardEvent, type EventType, type MatchDetail, type Side, type Spot } from "@/lib/match-detail";

type Team = { name: string; crest: ReactNode };
type Text = (typeof DETAIL_TEXT)[Locale];
const SIDES = ["home", "away"] as const;
/** Hỏi thưa hơn ô tỉ số: nguồn chỉ được hỏi vài lần mỗi trận. */
const ASK_MS = 90_000;
const REPLAY_MS = 20_000, GOAL_HOLD_MS = 1_700;

function useDetail(id: number, iso: string, saved: MatchDetail | null): MatchDetail | null {
  const [got, setGot] = useState<MatchDetail | null>(null);
  useEffect(() => {
    let gone = false;
    const ask = async () => {
      if (document.hidden || !detailWindow(iso, Date.now())) return;
      try {
        const res = await fetch(detailPath(id)), next = res.ok ? parseDetail(((await res.json()) as { detail: unknown }).detail) : null;
        if (next && !gone) setGot((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      } catch { /* Mất mạng: giữ bản đang có. */ }
    };
    void ask();
    const timer = setInterval(ask, ASK_MS);
    return () => { gone = true; clearInterval(timer); };
  }, [id, iso]);
  return got ?? saved;
}

/** Chạy lại trận: đồng hồ đi từ 0 tới hết trận, dừng một nhịp ở mỗi bàn thắng. null = không chạy. */
function useReplay(board: Board): { clock: number | null; toggle: () => void } {
  const [clock, setClock] = useState<number | null>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const stop = () => { cancelAnimationFrame(frame.current); setClock(null); };
  const start = () => {
    const goals = board.events.filter((e) => isGoal(e.t)).map((e) => e.at);
    let at = 0, last = performance.now(), hold = 0, painted = 0;
    const tick = (now: number) => {
      const step = Math.min(100, now - last); last = now;
      if (hold > 0) hold -= step;
      else {
        const next = at + (step / REPLAY_MS) * board.end, goal = goals.find((g) => g > at && g <= next);
        at = goal ?? next;
        if (goal !== undefined) hold = GOAL_HOLD_MS;
      }
      if (at >= board.end && hold <= 0) return setClock(null);
      // Hai mươi hình mỗi giây là đủ mượt, vì các phần tử tự chuyển động bằng CSS.
      if (now - painted > 48) { painted = now; setClock(at); }
      frame.current = requestAnimationFrame(tick);
    };
    setClock(0);
    frame.current = requestAnimationFrame(tick);
  };
  return { clock, toggle: clock === null ? start : stop };
}

export function Icon({ t, className = "size-4" }: { t: EventType; className?: string }) {
  if (t === "yellow" || t === "red") return <svg viewBox="0 0 16 16" aria-hidden="true" className={className}><rect x="3.5" y="1" width="9" height="14" rx="1.5" fill={t === "red" ? "#ff4d4d" : "#ffd23f"} /></svg>;
  if (t === "sub") return <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13V3M2 6l3-3 3 3" stroke="#5ee0a0" /><path d="M11 3v10M8 10l3 3 3-3" stroke="#ff8a8a" /></svg>;
  if (t === "var") return <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="1.5" y="3" width="13" height="8.5" rx="1.2" /><path d="M5 14.2h6" /></svg>;
  const tint = t === "own" ? "#ff8a8a" : t === "missed" ? "#8496ac" : "#ffffff";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="10.5" fill={tint} /><path d="m12 7.2 4.5 3.3-1.7 5.3H9.2l-1.7-5.3z" fill="#0b1420" />
      <path d="M12 7.2V1.8M16.5 10.5l5.2-1.6M14.8 15.8l3.3 4.5M9.2 15.8l-3.3 4.5M7.5 10.5 2.3 8.9" stroke="#0b1420" strokeWidth="1.5" />
      {t === "missed" && <path d="m5 5 14 14" stroke="#ff4d4d" strokeWidth="3" />}
    </svg>
  );
}

const Shirt = ({ side, keeper }: { side: Side; keeper: boolean }) => (
  <svg viewBox="0 0 40 36" aria-hidden="true" className="mc-shirt absolute inset-0 size-full">
    <path d="M13 2 3 7l3.5 9L10 14.5V34h20V14.5l3.5 1.5L37 7 27 2c-1.5 3.5-12.5 3.5-14 0Z" fill={keeper ? "#ffd23f" : side === "home" ? "#f6f9fc" : "#22b8ff"} stroke="#06101c" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M10 14.5V34h4V4M30 14.5V34h-4V4" fill="#06101c" opacity="0.09" />
  </svg>
);

function PlayerSpot({ p, hot, order, text }: { p: Spot; hot: boolean; order: number; text: Text }) {
  const { marks: k } = p, down = p.side === "home";
  const left = down ? p.across : 100 - p.across, top = down ? 98 - p.deep * 0.48 : 2 + p.deep * 0.48;
  const said = [p.n, k.goals > 0 && `${text.types.goal} ×${k.goals}`, k.own > 0 && text.types.own, k.yellow && text.types.yellow, k.red && text.types.red, k.on && `${text.on(p.n)} ${k.on}, ${text.off(k.off!)}`].filter(Boolean).join(", ");
  return (
    <li className="mc-player absolute w-0" style={{ left: `${left}%`, top: `${top}%`, "--wait": `${order * 0.045}s` } as CSSProperties}>
      <span key={k.on ?? "đá chính"} className={`mc-stand flex w-20 -translate-x-1/2 flex-col items-center ${k.red ? "opacity-45 grayscale" : ""}`}>
        <span className="sr-only">{said}</span>
        <span aria-hidden="true" className={`relative grid h-7 w-8 place-items-center sm:h-9 sm:w-10 ${hot ? "mc-hot" : ""}`}>
          <Shirt side={p.side} keeper={p.line === 0} />
          <b className="relative font-display text-xs text-[#06101c] tabular-nums sm:text-sm">{p.no ?? ""}</b>
          {k.goals > 0 && <span className="mc-badge absolute -top-1.5 -right-2 flex">{Array.from({ length: Math.min(k.goals, 4) }, (_, i) => <Icon key={i} t="goal" className="-ml-1 size-3.5 drop-shadow sm:size-4" />)}</span>}
          {k.own > 0 && <span className="mc-badge absolute -top-1.5 -right-2"><Icon t="own" className="size-3.5 sm:size-4" /></span>}
          {(k.yellow || k.red) && <span className="mc-badge absolute -top-1 -left-1.5"><Icon t={k.red ? "red" : "yellow"} className="size-3.5 sm:size-4" /></span>}
        </span>
        <span aria-hidden="true" className="mt-0.5 max-w-full truncate rounded bg-[#06101c]/80 px-1 text-[0.65rem] leading-4 font-semibold text-white sm:text-xs" style={{ color: "#fff" }}>{shirtName(p.n)}</span>
        {k.on && <span aria-hidden="true" className="mc-badge flex items-center text-[0.6rem] leading-3 font-bold text-[#8dffc4]"><Icon t="sub" className="size-3" />{k.on}</span>}
      </span>
    </li>
  );
}

function Pitch({ detail, board, upTo, hot, home, away, text }: { detail: MatchDetail; board: Board; upTo: number; hot: BoardEvent | null; home: Team; away: Team; text: Text }) {
  const l = detail.lineups!;
  const spots = SIDES.flatMap((s) => pitchSpots(l[s], s, board.events, upTo));
  const scorer = hot && (hot.t === "own" ? (hot.s === "home" ? "away" : "home") : hot.s);
  return (
    <div>
      <h3 className="font-display text-lg font-bold">{text.pitch}</h3>
      <div className="mc-scene mt-3">
        <div className="mc-pitch relative mx-auto">
          <svg viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.4">
            <path d="M2 2h64v96H2zM2 50h64M18 2v14h32V2M18 98V84h32v14M26 2v5h16V2M26 98v-5h16v5" /><ellipse cx="34" cy="50" rx="9" ry="8.5" />
            <path d="M27 16a8.5 6 0 0 0 14 0M27 84a8.5 6 0 0 1 14 0" /><circle cx="34" cy="50" r="0.6" fill="#fff" />
          </svg>
          {hot && <span key={`${hot.at}${hot.s}`} aria-hidden="true" className={`mc-wave absolute inset-x-0 h-1/2 ${hot.s === "home" ? "bottom-0" : "top-0 rotate-180"}`} />}
          <ul className="mc-players absolute inset-0">
            {spots.map((p, i) => <PlayerSpot key={`${p.side}${p.line}-${p.across}`} p={p} order={i % 11} text={text} hot={scorer === p.side && hot !== null && (hot.pi !== null && p.i !== null ? hot.pi === p.i : hot.p === p.n)} />)}
          </ul>
        </div>
      </div>
      <div className="mt-3 flex justify-between gap-4 text-sm">
        {([["home", home], ["away", away]] as const).map(([s, team]) => <span key={s} className="flex items-center gap-2 font-semibold"><i className={`size-3 rounded-sm ${s === "home" ? "bg-[#f6f9fc]" : "bg-[#22b8ff]"}`} />{team.name} <span className="font-normal whitespace-nowrap text-neutral-600 tabular-nums">{l[s].formation}</span></span>)}
      </div>
      {(l.home.bench.length > 0 || l.away.bench.length > 0) && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold">{text.bench}</summary>
          <div className="mt-2 grid grid-cols-2 gap-4 text-neutral-700">
            {SIDES.map((s) => <ul key={s} className="space-y-1">{l[s].bench.map((p) => <li key={`${p.i}${p.n}`}><span className="mr-1.5 inline-block w-5 text-right text-neutral-600 tabular-nums">{p.no}</span>{p.n}</li>)}</ul>)}
          </div>
        </details>
      )}
    </div>
  );
}

/** Trục trận đấu: chủ nhà ở trên, khách ở dưới; vạch nhỏ là cú sút. Danh sách bên dưới nói đủ bằng chữ nên hình này ẩn với trình đọc màn hình. */
function Strip({ board, upTo, moving, text }: { board: Board; upTo: number; moving: boolean; text: Text }) {
  const left = (at: number) => 2 + (at / board.end) * 96;
  const lanes: Record<Side, number[]> = { home: [], away: [] };
  const placed = board.events.map((e) => {
    // Sự kiện sát nhau thì xếp thành tầng, để biểu tượng không đè lên nhau.
    const row = lanes[e.s]; let lane = row.findIndex((x) => left(e.at) - x > 6.5);
    if (lane < 0) lane = row.length < 4 ? row.length : 3;
    row[lane] = left(e.at);
    return { e, lane };
  });
  return (
    <div aria-hidden="true" className="relative mt-5 h-52 overflow-hidden rounded-xl bg-[#0a121d] select-none">
      <span className="absolute inset-y-0 border-l border-dashed border-neutral-300" style={{ left: `${left(board.half)}%` }}><i className="absolute bottom-1 left-1 text-[0.65rem] text-neutral-600 not-italic">{text.half}</i></span>
      {board.shots.map((s, i) => <span key={i} className={`absolute w-[3px] rounded-full transition-all duration-300 ${s.s === "home" ? "bottom-1/2 mb-1.5 bg-[#f6f9fc]" : "top-1/2 mt-1.5 bg-[#22b8ff]"}`} style={{ left: `${left(s.at)}%`, height: s.at <= upTo ? (s.o === "goal" ? 26 : s.o === "saved" || s.o === "post" ? 18 : 10) : 0, opacity: s.o === "goal" ? 1 : 0.45 }} />)}
      <span className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-neutral-200" style={{ left: "2%", width: "96%" }} />
      <span className={`absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-linear-to-r from-[#5d7a12] to-accent ${moving ? "" : "mc-run"}`} style={{ left: "2%", width: `${left(upTo) - 2}%` }} />
      {placed.filter(({ e }) => e.at <= upTo).map(({ e, lane }, i) => (
        <span key={`${e.t}${e.at}${e.s}${e.p}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${left(e.at)}%`, top: `calc(50% ${e.s === "home" ? "-" : "+"} ${34 + lane * 18}px)` }}>
          <span className="mc-pop block" style={{ "--wait": moving ? "0s" : `${0.2 + (e.at / board.end) * 0.9 + i * 0.01}s` } as CSSProperties}><Icon t={e.t} className={isGoal(e.t) ? "size-6 drop-shadow-[0_0_8px_rgb(197_242_68/0.9)]" : "size-4"} /></span>
        </span>
      ))}
      <span className="absolute inset-y-2 w-px bg-accent" style={{ left: `${left(upTo)}%` }}><i className="mc-head absolute top-1/2 left-1/2 size-3 -translate-1/2 rounded-full bg-accent" /></span>
    </div>
  );
}

function Moments({ detail, board, upTo, text }: { detail: MatchDetail; board: Board; upTo: number; text: Text }) {
  const seen = board.events.filter((e) => e.at <= upTo);
  return (
    <div>
      <h3 className="font-display text-lg font-bold">{text.moments}</h3>
      {seen.length === 0 && board.unnamed[0] + board.unnamed[1] === 0 && <p className="mt-2 text-sm text-neutral-600">{text.nothing}</p>}
      <ol className="mc-spine relative mt-3 space-y-1.5">
        {seen.map((e, i) => {
          const p = nameOf(detail, e.p, e.pi), q = nameOf(detail, e.q, e.qi), goal = isGoal(e.t);
          const under = e.t === "sub" ? (p ? text.off(p) : null) : goal && q ? text.assist(q) : e.t === "goal" || e.t === "yellow" || e.t === "red" ? null : text.types[e.t];
          return (
            <li key={`${e.t}${e.at}${e.s}${e.p}`} className="mc-moment grid grid-cols-[1fr_3.25rem_1fr] items-center gap-2" style={{ "--wait": `${Math.min(i, 14) * 0.05}s`, "--from": e.s === "home" ? "-1.5rem" : "1.5rem" } as CSSProperties}>
              <span className={`flex min-w-0 items-center gap-2 text-sm ${e.s === "home" ? "col-start-1 row-start-1 flex-row-reverse text-right" : "col-start-3 row-start-1"} ${goal ? "rounded-lg bg-accent/15 px-2 py-1.5 ring-1 ring-accent/40" : ""}`}>
                <Icon t={e.t} className={goal ? "size-5 shrink-0" : "size-4 shrink-0"} />
                <span className="min-w-0"><span className="sr-only">{text.types[e.t]}: </span><b className={`block leading-tight ${goal ? "text-base" : "font-semibold"}`}>{(e.t === "sub" ? q : p) ?? text.types[e.t]}</b>{under && <span className="block text-xs text-neutral-600">{under}</span>}</span>
              </span>
              <span className={`relative z-10 col-start-2 row-start-1 mx-auto rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${goal ? "bg-accent text-page" : "bg-neutral-100"}`}>{goal ? `${e.score[0]}–${e.score[1]}` : minuteText(e)}{goal && <span className="block text-[0.65rem] leading-3">{minuteText(e)}</span>}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function Stats({ detail, home, away, locale }: { detail: MatchDetail; home: Team; away: Team; locale: Locale }) {
  const text = DETAIL_TEXT[locale], stats = detail.stats!;
  const show = (k: string, n: number) => (k === "possession" || k === "accuracy" ? text.percent(n) : n.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", k === "xg" ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}));
  return (
    <div>
      <h3 className="font-display text-lg font-bold">{text.stats}</h3>
      <div className="mt-2 flex justify-between text-sm font-semibold"><span>{home.name}</span><span className="text-[#22b8ff]">{away.name}</span></div>
      <dl className="mt-2 space-y-3">
        {STATS.flatMap((k, i) => { const v = stats[k]; return v ? [{ k, v, i }] : []; }).map(({ k, v, i }) => {
          const all = v[0] + v[1], share = (n: number) => (k === "accuracy" ? n : all === 0 ? 0 : (n / all) * 100);
          return (
            <div key={k}>
              <dt className="sr-only">{text.stat[k]}</dt>
              <dd>
                <span className="grid grid-cols-[4rem_1fr_4rem] items-baseline text-sm tabular-nums">
                  <b className={`font-display text-lg leading-none ${v[0] < v[1] ? "opacity-60" : ""}`}><span className="sr-only">{home.name} </span>{show(k, v[0])}</b><span aria-hidden="true" className="text-center text-neutral-700">{text.stat[k]}</span>
                  <b className={`text-right font-display text-lg leading-none text-[#22b8ff] ${v[1] < v[0] ? "opacity-70" : ""}`}><span className="sr-only">{away.name} </span>{show(k, v[1])}</b>
                </span>
                <span aria-hidden="true" className="mt-1.5 grid grid-cols-2 gap-1" style={{ "--wait": `${i * 0.06}s` } as CSSProperties}>
                  <span className="h-1.5 overflow-hidden rounded-l-full bg-neutral-100"><i className="mc-duel ml-auto block h-full origin-right rounded-l-full bg-[#f6f9fc] transition-[width] duration-700" style={{ width: `${share(v[0])}%` }} /></span>
                  <span className="h-1.5 overflow-hidden rounded-r-full bg-neutral-100"><i className="mc-duel block h-full origin-left rounded-r-full bg-[#22b8ff] transition-[width] duration-700" style={{ width: `${share(v[1])}%` }} /></span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function Goalmouth({ board, upTo, home, away, text }: { board: Board; upTo: number; home: Team; away: Team; text: Text }) {
  const on = board.shots.filter((s) => s.z && (s.o === "goal" || s.o === "saved"));
  if (on.length === 0) return null;
  return (
    <div>
      <h3 className="font-display text-lg font-bold">{text.goalmouth}</h3>
      <div className="mt-3 grid grid-cols-2 gap-4">
        {([["home", home], ["away", away]] as const).map(([side, team]) => {
          const used = new Map<string, number>();
          return (
            <figure key={side} className="min-w-0">
              <svg viewBox="0 0 120 58" role="img" aria-label={`${team.name}: ${on.filter((s) => s.s === side).map((s) => `${minuteText(s)} ${s.p ?? ""} ${text.outcomes[s.o]}`).join("; ") || "0"}`} className="w-full">
                <defs><pattern id={`net-${side}`} width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0l5 5M5 0 0 5" stroke="#fff" strokeOpacity="0.16" strokeWidth="0.4" /></pattern></defs>
                <path d="M6 55V5h108v50" fill={`url(#net-${side})`} stroke="#f3f7fb" strokeWidth="2.5" strokeLinejoin="round" /><path d="M0 55h120" stroke="#3f7d3a" strokeWidth="2" />
                {on.filter((s) => s.s === side).map((s) => {
                  const key = s.z!.join(), n = used.get(key) ?? 0; used.set(key, n + 1);
                  // Nguồn chỉ cho góc khung thành: các cú cùng góc trải ra quanh tâm góc đó.
                  const x = 60 + s.z![0] * 36 + Math.cos(n * 2.4) * n * 5.5, y = 42 - s.z![1] * 26 + Math.sin(n * 2.4) * n * 3.5;
                  return s.at <= upTo && (
                    <g key={`${s.at}${s.p}`} className="mc-shot" style={{ transformOrigin: `${x}px ${y}px` }}>
                      {s.o === "goal" ? <><circle cx={x} cy={y} r="8" fill="#c5f244" opacity="0.3" /><circle cx={x} cy={y} r="4.8" fill="#c5f244" stroke="#06101c" /><path d={`M${x} ${y - 2.4}l2.3 1.7-.9 2.7h-2.8l-.9-2.7z`} fill="#06101c" /></> : <circle cx={x} cy={y} r="3.6" fill={side === "home" ? "#f6f9fc" : "#22b8ff"} fillOpacity="0.75" stroke="#06101c" strokeWidth="0.8" />}
                    </g>
                  );
                })}
              </svg>
              <figcaption className="mt-1 text-center text-sm font-semibold">{team.name}</figcaption>
            </figure>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-neutral-600">{text.shotNote(on.length, board.shots.length)}</p>
    </div>
  );
}

/**
 * Trung tâm trận đấu kiểu đồ hoạ truyền hình. `children`: dòng thời gian tỉ số, hiện khi chưa có sự kiện nào từ nguồn phụ.
 * Tỉ số luôn là tỉ số của nguồn chính; chỉ lúc chạy lại trận mới là tỉ số tại thời điểm đó.
 */
export function MatchCentre({ locale, saved, score, home, away, children, ...match }: LiveOf & { locale: Locale; saved: MatchDetail | null; score: [number, number] | null; home: Team; away: Team; children: ReactNode }) {
  const live = useLiveMatch(match), detail = useDetail(match.id, match.iso, saved);
  const now = live?.score ?? score, over = match.done || live?.status === "finished", h = now?.[0], a = now?.[1];
  const board = useMemo(() => matchBoard(detail ?? { events: [], stats: null, shots: null, lineups: null, clock: null, at: null }, h === undefined || a === undefined ? null : [h, a], over), [detail, h, a, over]);
  const { clock, toggle } = useReplay(board);
  if (!detail) return <>{children}</>;
  const text = DETAIL_TEXT[locale], teams = { home, away }, upTo = clock ?? board.upTo, moving = clock !== null;
  const past = board.events.filter((e) => e.at <= upTo), last = past.findLast((e) => isGoal(e.t)) ?? null;
  const shown = moving ? (last?.score ?? [0, 0]) : now;
  // Bàn đang được ăn mừng: vừa chạy tới lúc xem lại, hay vừa ghi trong bốn phút qua của trận đang đá.
  const hot = last && (moving ? upTo - last.at < 3 : !over && detail.clock !== null && detail.clock - last.m <= 4) ? last : null;
  const playing = !over && (live?.status === "live" || live?.status === "halftime"), named = board.unnamed[0] + board.unnamed[1] === 0;
  return (
    <>
      <section aria-labelledby="tran-dau" className="on-dark mc relative mt-8 overflow-hidden rounded-3xl border border-neutral-200 p-4 shadow-card sm:p-7">
        <span aria-hidden="true" className="mc-beam" /><span aria-hidden="true" className="mc-beam mc-beam-2" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <h2 id="tran-dau" className="scroll-mt-14 text-sm font-bold tracking-widest uppercase">{text.title}</h2>
          <span className="flex items-center gap-2 rounded-full bg-neutral-100 px-3 py-1 text-sm font-bold tabular-nums">
            {playing && !moving && <LiveDot />}
            {moving ? `${text.replaying} · ${clockText(upTo, board.half)}` : over ? LIVE_TEXT[locale].done : playing ? `${LIVE_TEXT[locale][live?.status === "halftime" ? "break" : "playing"]}${detail.clock ? ` · ${text.upTo(detail.clock)}` : ""}` : text.expected}
          </span>
        </div>

        <div className="relative mt-5 grid grid-cols-[1fr_auto_1fr] items-start gap-3 sm:gap-8">
          {SIDES.map((s) => (
            <div key={s} className={`min-w-0 text-center ${s === "home" ? "col-start-1" : "col-start-3"} row-start-1`}>
              <span className={`halo mx-auto grid w-fit place-items-center ${hot?.s === s ? "mc-cheer" : ""}`}>{teams[s].crest}</span>
              <b className="mt-3 block font-display text-lg leading-tight sm:text-2xl">{teams[s].name}</b>
              <ul className="mt-2 space-y-0.5 text-xs text-neutral-700 sm:text-sm">
                {past.filter((e) => e.s === s && (isGoal(e.t) || e.t === "red")).map((e) => <li key={`${e.at}${e.p}`} className="mc-pop flex items-center justify-center gap-1"><Icon t={e.t} className="size-3 shrink-0" />{shirtName(nameOf(detail, e.p, e.pi) ?? text.types[e.t])} {minuteText(e)}</li>)}
              </ul>
            </div>
          ))}
          <p className="col-start-2 row-start-1 flex items-center gap-1 font-display text-6xl leading-none font-bold tabular-nums sm:gap-2 sm:text-8xl">
            {shown ? <><span key={`h${shown[0]}`} className="mc-flip">{shown[0]}</span><span className="text-3xl text-neutral-500 sm:text-5xl">–</span><span key={`a${shown[1]}`} className="mc-flip">{shown[1]}</span></> : <span className="text-neutral-500">vs</span>}
          </p>
        </div>
        {hot && (
          <div key={`${hot.at}${hot.s}`} aria-hidden="true" className="mc-goal pointer-events-none absolute inset-x-0 top-16 z-20 flex items-center justify-center gap-4 bg-accent py-5 text-page sm:top-20">
            <Icon t={hot.t} className="mc-spin size-12" /><span><b className="block font-display text-4xl leading-none italic sm:text-6xl">{text.goal}</b><span className="text-sm font-bold sm:text-lg">{nameOf(detail, hot.p, hot.pi) ?? teams[hot.s].name} · {minuteText(hot)}</span></span>
          </div>
        )}

        {board.events.length + board.shots.length > 0 && <Strip board={board} upTo={upTo} moving={moving} text={text} />}
        {over && named && board.events.length > 0 && (
          <button type="button" onClick={toggle} className="mc-replay mx-auto mt-4 flex min-h-11 items-center gap-2 rounded-full bg-accent px-6 font-bold text-page">
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4" fill="currentColor">{moving ? <path d="M3 3h10v10H3z" /> : <path d="M4 2.5v11L13.5 8z" />}</svg>{moving ? text.stop : text.replay}
          </button>
        )}

        <div className="relative mt-7 grid gap-8 lg:grid-cols-2">
          {detail.lineups && <Pitch detail={detail} board={board} upTo={upTo} hot={hot} home={home} away={away} text={text} />}
          {(board.events.length > 0 || playing || over) && <Moments detail={detail} board={board} upTo={upTo} text={text} />}
          {detail.stats && <Stats detail={detail} home={home} away={away} locale={locale} />}
          <Goalmouth board={board} upTo={upTo} home={home} away={away} text={text} />
        </div>
        {SIDES.map((s, i) => board.unnamed[i]! > 0 && <p key={s} className="mt-4 text-sm text-neutral-700">{text.unnamed(board.unnamed[i]!, teams[s].name)}</p>)}
        <p className="mt-6 text-sm text-neutral-600">{text.note}</p>
      </section>
      {board.events.length === 0 && children}
    </>
  );
}
