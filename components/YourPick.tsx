"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";
import type { Outcome } from "@/lib/match-view";
import { PICKS_EVENT, PICKS_KEY, parsePicks, picksText, record, setPick, settle, type Picks } from "@/lib/picks";

// Trình duyệt chặn bộ nhớ (chế độ riêng tư, cài đặt) thì coi như chưa chọn, không báo lỗi.
function read(): string {
  try {
    return window.localStorage.getItem(PICKS_KEY) ?? "";
  } catch {
    return "";
  }
}
function write(picks: Picks) {
  try {
    window.localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(PICKS_EVENT));
}
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(PICKS_EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(PICKS_EVENT, notify);
  };
}
const never = () => () => {};

/**
 * Ba nút chọn kết quả trước giờ bóng lăn; sau đó khoá lại; có kết quả thì báo trúng hay trượt và thành tích so với mô hình.
 * Mọi thứ nằm trên máy người đọc. `model`: kết quả mô hình cho xác suất cao nhất, nếu có bản khoá.
 */
export function YourPick({ matchId, kickoff, confirmed, names, outcome, model, locale }: {
  matchId: number; kickoff: string; confirmed: boolean; names: { home: string; away: string }; outcome: Outcome | null; model: Outcome | null; locale: Locale;
}) {
  const text = picksText(locale);
  const raw = useSyncExternalStore<string | undefined>(subscribe, read, () => undefined);
  const started = useSyncExternalStore(never, () => Date.now() >= Date.parse(kickoff), () => false);
  const picks = useMemo(() => parsePicks(raw ?? null), [raw]);
  const mine = picks[matchId];
  // Trận đã có kết quả mà mình từng đoán: ghi kết quả vào bộ nhớ một lần để cộng vào thành tích.
  useEffect(() => {
    if (raw === undefined || !outcome || !mine || mine.outcome) return;
    write(settle(picks, matchId, outcome, model));
  }, [raw, outcome, mine, picks, matchId, model]);

  const label = (o: Outcome) => (o === "draw" ? text.draw : text.win(o === "home" ? names.home : names.away));
  const open = !outcome && !started && confirmed;
  const tally = record(picks);
  if (raw === undefined) return <div className="mt-8 min-h-24" />;
  // Trận đã qua mà người đọc không đoán: không có gì để nói, trừ khi họ đã có thành tích.
  if (!open && !mine && tally.settled === 0) return null;
  return (
    <section aria-labelledby="ban-doan" className="mt-8 max-w-3xl border border-neutral-300 p-4">
      <h3 id="ban-doan" className="text-lg font-bold">{text.title}</h3>
      {open && (
        <>
          <p className="mt-1">{text.ask}</p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={text.ask}>
            {(["home", "draw", "away"] as const).map((o) => (
              <button key={o} type="button" aria-pressed={mine?.pick === o} onClick={() => write(setPick(picks, matchId, o, Date.now(), Date.parse(kickoff)))}
                className={`rounded border border-neutral-900 px-3 py-2 text-sm font-semibold ${mine?.pick === o ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}>
                {label(o)}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="mt-3" aria-live="polite">
        {outcome && mine ? (mine.pick === outcome ? text.right(label(mine.pick)) : text.wrong(label(mine.pick), label(outcome)))
          : mine ? (open ? text.chosen(label(mine.pick)) : text.locked(label(mine.pick)))
          : !open && !outcome ? text.missed : null}
      </p>
      {tally.settled > 0 && (
        <p className="mt-2">
          {text.record(tally.right, tally.settled)}
          {tally.with_model > 0 && <> {text.versus(tally.mine_with_model, tally.model_right, tally.with_model)}</>}
        </p>
      )}
      <p className="mt-2 text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}
