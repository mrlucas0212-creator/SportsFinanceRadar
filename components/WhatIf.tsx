"use client";

import { useMemo, useState } from "react";
import type { Tiebreaker } from "@/packages/engine/rules/league";
import type { Match, Team } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { unpackPlayed, whatIf, whatIfText, type Guess, type PlayedRow } from "@/lib/what-if";

/**
 * Người đọc chọn kết quả vòng tới, bảng xếp lại ngay trên máy. Không lưu, không gửi, không dùng mô hình.
 * `played`: mọi trận đã đá của mùa (bản gọn); `fixtures`: các trận được chọn, đã lọc ở máy chủ lúc dựng trang.
 */
export function WhatIf({ teams, played, fixtures, tiebreakers, dates, locale }: {
  teams: Team[]; played: PlayedRow[]; fixtures: Match[]; tiebreakers: Tiebreaker[] | null; dates: Record<number, string>; locale: Locale;
}) {
  const text = whatIfText(locale);
  const [guesses, setGuesses] = useState<Record<number, Guess | undefined>>({});
  const matches = useMemo(() => [...unpackPlayed(played), ...fixtures], [played, fixtures]);
  const rows = useMemo(() => whatIf(teams, matches, tiebreakers, guesses), [teams, matches, tiebreakers, guesses]);
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const picked = Object.values(guesses).filter(Boolean).length;
  const moved = rows.filter((r) => r.rank !== r.was).length;
  const options: Guess[] = ["home", "draw", "away"];
  const summary = text.summary(picked, moved, byId.get(rows[0]!.team_id)!.name, rows[0]!.points);

  return (
    <section aria-labelledby="gia-su" className="mt-12">
      <h2 id="gia-su" className="scroll-mt-16 text-xl font-bold">{text.title}</h2>
      <p className="mt-1 max-w-3xl">{text.lead}</p>
      {fixtures.length === 0 ? (
        <p className="mt-3 text-neutral-600">{text.empty}</p>
      ) : (
        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          <div>
            <h3 className="font-bold">{text.fixtures}</h3>
            <ul className="mt-2">
              {fixtures.map((m) => {
                const home = byId.get(m.home_team_id)!;
                const away = byId.get(m.away_team_id)!;
                const label = (o: Guess) => (o === "draw" ? text.draw : o === "home" ? home.short_name : away.short_name);
                const full = (o: Guess) => (o === "draw" ? text.draw : text.win(o === "home" ? home.name : away.name));
                return (
                  <li key={m.id} className="border-b border-neutral-200 py-2">
                    <p className="text-sm text-neutral-600">{dates[m.id]}</p>
                    <div className="mt-1 grid grid-cols-[1fr_auto_1fr] gap-1" role="group" aria-label={`${home.name} – ${away.name}`}>
                      {options.map((o) => (
                        <button key={o} type="button" aria-pressed={guesses[m.id] === o} aria-label={full(o)}
                          onClick={() => setGuesses((g) => ({ ...g, [m.id]: g[m.id] === o ? undefined : o }))}
                          className={`min-h-11 rounded border border-neutral-900 px-2 py-1.5 text-sm font-semibold ${o === "draw" ? "px-3" : "truncate"} ${guesses[m.id] === o ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}>
                          {label(o)}
                        </button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
            <button type="button" disabled={picked === 0} onClick={() => setGuesses({})} className="mt-3 text-sm font-semibold underline disabled:text-neutral-400 disabled:no-underline">
              {text.reset}
            </button>
            {/* Điện thoại: bảng nằm dưới danh sách trận, nên nhắc kết quả ngay đây và cho nhảy xuống bảng. */}
            {picked > 0 && (
              <p className="mt-3 text-sm lg:hidden">
                {summary} <a href="#bang-gia-su" className="font-semibold underline">{text.see}</a>
              </p>
            )}
          </div>
          <div>
            <h3 id="bang-gia-su" className="scroll-mt-4 font-bold">{text.table}</h3>
            <p className="mt-1 text-sm" aria-live="polite">
              {picked === 0 ? text.none : summary}
            </p>
            <table className="mt-2 w-full tabular-nums">
              <thead className="border-b-2 border-neutral-900 text-left text-sm">
                <tr>
                  <th scope="col" className="py-1.5 pr-2">{text.rank}</th>
                  <th scope="col" className="pr-2">{text.change}</th>
                  <th scope="col" className="w-full">{text.team}</th>
                  <th scope="col" className="px-2 text-right">{text.played}</th>
                  <th scope="col" className="pl-2 text-right">{text.points}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const step = r.was - r.rank;
                  const gained = r.points - r.was_points;
                  return (
                    <tr key={r.team_id} className={`border-b border-neutral-200 ${step !== 0 ? "bg-neutral-100" : ""}`}>
                      <td className="py-1.5 pr-2 pl-1">{r.rank}</td>
                      <td className="pr-2 text-sm whitespace-nowrap" aria-label={step > 0 ? text.up(step) : step < 0 ? text.down(-step) : text.same}>
                        {step > 0 ? `▲${step}` : step < 0 ? `▼${-step}` : "–"}
                      </td>
                      <th scope="row" className={`text-left ${gained > 0 ? "font-bold" : "font-normal"}`}>{byId.get(r.team_id)!.name}</th>
                      <td className="px-2 text-right">{r.played}</td>
                      <td className="pr-1 pl-2 text-right whitespace-nowrap">
                        <span className="font-semibold">{r.points}</span>
                        {gained > 0 && <span className="text-sm text-neutral-600"> (+{gained})</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}
