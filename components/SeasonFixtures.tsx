"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "@/components/Link";
import { LiveScore } from "@/components/Live";
import { ByKickoff, useZone } from "@/components/LocalTime";
import type { Locale } from "@/lib/i18n";
import type { FixtureRow } from "@/lib/season-fixtures";

export type FixtureTeam = { id: number; slug: string; name: string; full: string };
export type FixtureRound = { id: string; /** Nhãn ngắn trên dải vòng. */ short: string; title: string; note: string; rows: FixtureRow[] };
/** Chữ do máy chủ chọn sẵn một thứ tiếng, để tệp chữ không phải tải xuống. */
export type FixtureWords = { rounds: string; next: string | null; team: string; all: string; param: string; tbc: string; postponed: string; cancelled: string; waiting: string; live: string };

const CHANGED = "lich:doi";
function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener(CHANGED, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(CHANGED, notify);
  };
}

/**
 * Lịch cả mùa. Mọi trận có sẵn trong HTML để máy tìm kiếm đi theo được tới từng trang trận; chọn một đội thì lọc ngay trên máy người đọc.
 * Có giải 552 trận nên mỗi dòng phải nhẹ: một liên kết, kiểu dáng đặt ở danh sách cha, không kèm ảnh huy hiệu.
 */
export function SeasonFixtures({ rounds, teams, base, current, words, locale }: {
  rounds: FixtureRound[]; teams: FixtureTeam[]; base: string; current: string | null; words: FixtureWords; locale: Locale;
}) {
  const zone = useZone();
  const slug = useSyncExternalStore(subscribe, () => new URLSearchParams(window.location.search).get(words.param) ?? "", () => "");
  const team = teams.find((t) => t.slug === slug);
  const names = new Map(teams.map((t) => [t.id, t.name]));
  const strip = useRef<HTMLUListElement>(null);
  // Đưa ô của vòng sắp đá vào giữa dải; chỉ cuộn dải, không cuộn trang.
  useEffect(() => {
    const list = strip.current, chip = list?.querySelector<HTMLElement>("[data-now]"), box = list?.parentElement;
    if (chip && box) box.scrollLeft = chip.offsetLeft - box.clientWidth / 2;
  }, [team]);

  const tag = locale === "vi" ? "vi-VN" : "en-GB", month = locale === "vi" ? "numeric" : "short";
  const day = new Intl.DateTimeFormat(tag, { timeZone: zone, weekday: "short", day: "numeric", month });
  const hour = new Intl.DateTimeFormat(tag, { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  // Giờ chưa chốt: nguồn chỉ có ngày, đọc theo UTC để không lệch hôm trước hôm sau.
  const loose = new Intl.DateTimeFormat(tag, { timeZone: "UTC", day: "numeric", month });

  const pick = (next: string) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(words.param, next);
    else url.searchParams.delete(words.param);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(CHANGED));
  };
  const row = ([id, home, away, at, confirmed, state, score, path]: FixtureRow, label?: string) => {
    const when = new Date(at * 1000), iso = when.toISOString();
    const side = (t: number) => (t === team?.id ? <b>{names.get(t)}</b> : names.get(t));
    return (
      <li key={id}>
        <Link href={`${base}/${path}`}>
          <time dateTime={confirmed ? iso : iso.slice(0, 10)}>
            {label && <><i>{label}</i> </>}
            {confirmed ? day.format(when) : loose.format(when)}
            {state < 2 && <> <small>{confirmed ? hour.format(when) : words.tbc}</small></>}
          </time>{" "}
          <span>{side(home)}</span>{" "}
          <em>
            {state === 2 ? score : state === 3 ? words.postponed : state === 4 ? words.cancelled : (
              <LiveScore id={id} iso={iso} confirmed={confirmed === 1} done={false}>
                {score || (state === 1 ? words.live : <ByKickoff iso={iso} confirmed={confirmed === 1} before="–" after={words.waiting} />)}
              </LiveScore>
            )}
          </em>{" "}
          <span>{side(away)}</span>
        </Link>
      </li>
    );
  };
  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
          {words.team}
          <select value={team?.slug ?? ""} onChange={(e) => pick(e.target.value)} className="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 font-normal">
            <option value="">{words.all}</option>
            {teams.map((t) => <option key={t.id} value={t.slug}>{t.full}</option>)}
          </select>
        </label>
        {!team && current && words.next && <a href={`#${current}`} className="inline-flex min-h-11 items-center font-semibold text-accent underline-offset-4 hover:underline">{words.next}</a>}
      </div>
      {team ? (
        <ol className="fixtures mt-6 max-w-3xl">{rounds.flatMap((r) => r.rows.filter((m) => m[1] === team.id || m[2] === team.id).map((m) => ({ m, title: r.title }))).sort((a, b) => a.m[3] - b.m[3]).map(({ m, title }) => row(m, title))}</ol>
      ) : (
        <>
          <nav aria-label={words.rounds} className="league-strip sticky top-(--bar) z-10 -mx-4 mt-4 overflow-x-auto border-y border-neutral-200 bg-page/95 px-4 backdrop-blur xl:-mx-6 xl:px-6">
            <ul ref={strip} className="round-strip relative flex w-max">
              {rounds.map((r) => <li key={r.id}><a href={`#${r.id}`} title={r.title} data-now={r.id === current || undefined}>{r.short}</a></li>)}
            </ul>
          </nav>
          <div className="mt-2 grid gap-x-12 lg:grid-cols-2">
            {rounds.map((r) => (
              <section key={r.id} aria-labelledby={r.id} className="mt-8">
                <h2 id={r.id} className="scroll-mt-28 text-xl font-bold">{r.title} <span className="ml-1 text-sm font-normal text-neutral-600">{r.note}</span></h2>
                <ol className="fixtures mt-2">{r.rows.map((m) => row(m))}</ol>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
