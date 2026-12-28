"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "@/components/Link";
import { readPicks, subscribePicks, writePicks } from "@/components/picks-store";
import type { Locale } from "@/lib/i18n";
import { parsePicks, picksText, record, settleAll, threeWay, VERSUS_MIN, type Answers } from "@/lib/picks";

/** Người đọc so với Radar AI và bài đọc ngày. Kết quả các trận có sẵn trong trang; lựa chọn của người đọc không rời máy. */
export function PicksBoard({ answers, locale }: { answers: Answers; locale: Locale }) {
  const text = picksText(locale);
  const raw = useSyncExternalStore<string | undefined>(subscribePicks, readPicks, () => undefined);
  const saved = useMemo(() => parsePicks(raw ?? null), [raw]);
  const picks = useMemo(() => settleAll(saved, answers), [saved, answers]);
  useEffect(() => {
    if (picks !== saved) writePicks(picks);
  }, [picks, saved]);
  const score = threeWay(picks, answers), tally = record(picks), waiting = Object.keys(picks).length - tally.settled;
  return (
    <section id="so-tai" aria-labelledby="so-tai-h" className="mt-12 min-h-40 max-w-3xl scroll-mt-24">
      <h2 id="so-tai-h" className="text-xl font-bold">{text.board}</h2>
      {raw !== undefined && (Object.keys(picks).length === 0 ? (
        <p className="mt-2">{text.invite} <Link href={`/${locale}`} className="underline">{text.fixtures}</Link></p>
      ) : (
        <>
          {tally.settled > 0 && <p className="mt-2">{text.record(tally.right, tally.settled)}</p>}
          {score.n > 0 && (
            <>
              <p className="mt-2">{text.boardIntro(score.n)}</p>
              <table className="mt-3 w-full max-w-xl text-left tabular-nums">
                <thead className="border-b-2 border-neutral-900 text-sm">
                  <tr><th scope="col" className="py-2">{text.who}</th><th scope="col" className="py-2 text-right">{text.hits}</th></tr>
                </thead>
                <tbody>
                  {(["mine", "model", "mystic"] as const).map((k) => (
                    <tr key={k} className="border-b border-neutral-200">
                      <th scope="row" className="py-2 pr-3 font-semibold">{text.names[k]}</th>
                      <td className="py-2 text-right whitespace-nowrap">{score[k]}/{score.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-sm text-neutral-600">{score.n < VERSUS_MIN && `${text.small(VERSUS_MIN)} `}{text.rule}</p>
            </>
          )}
          {waiting > 0 && <p className="mt-2">{text.waiting(waiting)}</p>}
        </>
      ))}
      <p className="mt-2 text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}
