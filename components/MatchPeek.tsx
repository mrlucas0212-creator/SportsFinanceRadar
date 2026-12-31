"use client";

import { useEffect, useState } from "react";
import { crest } from "@/components/Crest";
import Link from "@/components/Link";
import { LiveDot, useLive } from "@/components/Live";
import { LocalTime } from "@/components/LocalTime";
import { Icon, Stats } from "@/components/MatchCentre";
import { HOME_TEXT, verdict, type BoardMatch, type BoardTeam } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";
import { LIVE_TEXT } from "@/lib/live";
import { DETAIL_TEXT, detailPath, isGoal, matchBoard, minuteText, nameOf, parseDetail, shirtName, type MatchDetail, type Side } from "@/lib/match-detail";
import { percents } from "@/lib/match-view";
import { PEEK_TEXT } from "@/lib/peek-text";

const SIDES = ["home", "away"] as const;
const BRIEF = ["possession", "xg", "shots", "on"] as const;
const ASK_MS = 90_000;
const TONE = { W: "bg-green-700 text-white", D: "bg-neutral-300 text-neutral-900", L: "bg-red-700 text-white" } as const;

/** Chi tiết của trận đang xem: trận đã xong hỏi một lần, trận đang đá hỏi lại mỗi phút rưỡi. Trận chưa bắt đầu thì không hỏi. */
function useBrief(id: number, begun: boolean, over: boolean): MatchDetail | null {
  const [got, setGot] = useState<MatchDetail | null>(null);
  useEffect(() => {
    if (!begun) return;
    let gone = false;
    const ask = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(detailPath(id));
        const next = res.ok ? parseDetail(((await res.json()) as { detail: unknown }).detail) : null;
        if (next && !gone) setGot(next);
      } catch { /* Mất mạng: bảng vẫn đủ phần dựng sẵn. */ }
    };
    void ask();
    const timer = over ? undefined : setInterval(ask, ASK_MS);
    return () => { gone = true; clearInterval(timer); };
  }, [id, begun, over]);
  return got;
}

/** Xem nhanh một trận ở cột phải trang chủ. Tỉ số lấy từ nguồn chính; người ghi bàn, thẻ đỏ và thống kê hỏi thêm khi mở. */
export function MatchPeek({ m, league, time, locale, onClose }: { m: BoardMatch; league: string; time: string; locale: Locale; onClose: () => void }) {
  const home = HOME_TEXT[locale], text = PEEK_TEXT[locale], words = DETAIL_TEXT[locale];
  const live = useLive({ id: m.id, iso: m.iso, confirmed: m.confirmed, done: m.done });
  const score = live?.score ?? m.score, over = m.done || live?.kind === "done";
  const detail = useBrief(m.id, m.done || live !== null, over);
  const board = detail && matchBoard(detail, score, over);
  const key = board?.events.filter((e) => isGoal(e.t) || e.t === "red") ?? [];
  const pct = m.p && percents(m.p) as [number, number, number];
  const told = m.p && over && score ? verdict(m.p, score) : null;
  const stats = detail?.stats && Object.fromEntries(BRIEF.flatMap((k) => (detail.stats![k] ? [[k, detail.stats![k]]] : [])));
  const teams = { home: { name: m.home.name, crest: null }, away: { name: m.away.name, crest: null } };
  const facts = m.home.rank && m.away.rank;
  const side = (t: BoardTeam) => (
    <span className="flex min-w-0 flex-col items-center gap-2 text-center">{crest(t, "lg")}<b className="line-clamp-2 text-sm leading-tight">{t.name}</b></span>
  );
  const form = (t: BoardTeam) => (
    <span className="flex gap-0.5">{[...(t.form ?? "")].map((r, i) => <abbr key={i} title={text.result[r as keyof typeof TONE]} className={`grid size-5 place-items-center rounded text-[0.65rem] font-bold no-underline ${TONE[r as keyof typeof TONE]}`}>{text.letter[r as keyof typeof TONE]}</abbr>)}</span>
  );
  return (
    <section aria-label={text.title(m.home.name, m.away.name)} className="on-dark mc overflow-hidden rounded-2xl border border-neutral-300 shadow-card">
      <div className="flex min-h-11 items-center justify-between gap-2 pl-4 text-[13px] text-neutral-700">
        <span className="truncate">{league}</span>
        <button type="button" onClick={onClose} aria-label={text.close} className="grid size-11 shrink-0 place-items-center hover:text-accent">
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m3 3 10 10M13 3 3 13" /></svg>
        </button>
      </div>
      <div className="px-4 pb-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
          {side(m.home)}
          <span className="pt-1 text-center">
            <span className="block font-display text-3xl leading-tight font-semibold whitespace-nowrap tabular-nums">{score ? `${score[0]}–${score[1]}` : m.confirmed ? time : "—"}</span>
            <span className="flex items-center justify-center gap-1.5 text-xs text-neutral-700">
              {live && live.kind !== "done" && <LiveDot />}{over ? LIVE_TEXT[locale].done : live ? LIVE_TEXT[locale][live.kind] : m.confirmed ? <LocalTime iso={m.iso} locale={locale} time={false} /> : home.tbc}
            </span>
          </span>
          {side(m.away)}
        </div>
        {key.length > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-x-3 text-xs text-neutral-700">
            {SIDES.map((s: Side) => (
              <li key={s}><ul className="space-y-1">{key.filter((e) => e.s === s).map((e) => (
                <li key={`${e.at}${e.p}`} className={`flex items-center gap-1 ${s === "home" ? "justify-end text-right" : ""}`}>
                  <span className="sr-only">{words.types[e.t]}: </span><Icon t={e.t} className="size-3 shrink-0" />{shirtName(nameOf(detail!, e.p, e.pi) ?? words.types[e.t])} {minuteText(e)}
                </li>
              ))}</ul></li>
            ))}
          </ul>
        )}
        {pct && (
          <div className="mt-4 border-t border-neutral-200 pt-3">
            <p className="flex justify-between gap-2 text-xs"><b className="text-accent">{home.model}</b>{told ? <b className={told.hit ? "text-accent" : "text-neutral-700"}>{told.hit ? `✓ ${home.right}` : `✕ ${home.wrong}`}</b> : <span className="text-neutral-700">{text.locked}</span>}</p>
            <p className="mt-1.5 flex justify-between font-display text-xl font-semibold tabular-nums"><span>{pct[0]}%</span><span className="text-neutral-700">{pct[1]}%</span><span>{pct[2]}%</span></p>
            <span role="img" aria-label={home.locked(...pct)} className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-full">
              <span className="bg-accent" style={{ width: `${pct[0]}%` }} /><span className="bg-neutral-500" style={{ width: `${pct[1]}%` }} /><span className="bg-neutral-900" style={{ width: `${pct[2]}%` }} />
            </span>
            <p className="mt-1 flex justify-between text-xs text-neutral-700"><span>{text.homeWin}</span><span>{home.draw}</span><span>{text.awayWin}</span></p>
            {m.likely && <p className="mt-2 text-sm">{text.likely(m.likely[0], m.likely[1], Math.round(m.likely[2] * 100))}</p>}
          </div>
        )}
        {stats && Object.keys(stats).length > 0 && <div className="mt-4 border-t border-neutral-200 pt-3"><Stats detail={{ ...detail!, stats }} home={teams.home} away={teams.away} locale={locale} /></div>}
        {facts && (
          <table className="mt-4 w-full border-t border-neutral-200 text-sm">
            <caption className="sr-only">{text.now}</caption>
            <thead><tr className="text-left text-xs text-neutral-700"><th scope="col" className="pt-3 font-semibold">{text.now}</th><th scope="col" className="pt-3 pr-3 font-normal">{text.rank}</th><th scope="col" className="pt-3 font-normal">{text.form}</th></tr></thead>
            <tbody>{[m.home, m.away].map((t) => <tr key={t.name}><th scope="row" className="max-w-28 truncate py-1 pr-2 text-left font-semibold">{t.name}</th><td className="pr-2 tabular-nums">{t.rank}</td><td>{form(t)}</td></tr>)}</tbody>
          </table>
        )}
        <div className="mt-4 grid gap-2">
          <Link href={m.href!} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 font-bold text-white hover:brightness-110">{home.open}<span aria-hidden="true">→</span></Link>
          {m.article && !over && <Link href={m.article} className="flex min-h-11 items-center justify-center rounded-xl border border-neutral-300 px-4 text-sm font-semibold hover:border-accent hover:text-accent">{home.preview}</Link>}
        </div>
        {detail && <p className="mt-3 text-xs text-neutral-600">{text.source}</p>}
      </div>
    </section>
  );
}
