"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { inPlayWindow, lateWindow, LIVE_PATH, LIVE_TEXT, liveView, parseLive, POLL_MS, type LiveMatch, type LiveView } from "@/lib/live";

/** Một kho cho cả trang: bao nhiêu ô tỉ số cũng chỉ một lượt hỏi. */
type Watch = { id: number; iso: string; confirmed: boolean; changed: () => void };
const watching = new Set<Watch>();
let latest = new Map<number, LiveMatch>();
let timer: ReturnType<typeof setInterval> | null = null;
let asking = false;
/** Trận đã qua khung giờ thì chỉ hỏi một lần: trận bỏ dở hay hoãn mà nguồn không báo sẽ không bao giờ có kết quả. */
const asked = new Set<number>();

/** Trận đã xong thì thôi hỏi: khung giờ theo dõi dài bốn tiếng, trận chỉ khoảng hai tiếng, mỗi lượt hỏi đều tính vào hạn của Worker. */
async function ask() {
  const now = Date.now();
  if (asking || document.hidden) return;
  const open = [...watching].filter((w) => latest.get(w.id)?.status !== "finished"), late = open.filter((w) => !asked.has(w.id) && lateWindow(w.iso, now));
  if (late.length === 0 && !open.some((w) => inPlayWindow(w.iso, now, w.confirmed))) return;
  asking = true;
  try {
    const res = await fetch(LIVE_PATH);
    const got = res.ok ? parseLive(await res.json()) : null;
    if (got) {
      for (const w of late) asked.add(w.id);
      const before = latest;
      // Ghép vào kho cũ chứ không thay: trận vừa xong ra khỏi khung giờ vẫn giữ kết quả cho tới khi người xem tải lại trang.
      latest = new Map([...latest, ...got.matches.map((m): [number, LiveMatch] => {
        const old = latest.get(m.id);
        // Không đổi thì giữ đúng đối tượng cũ, để ô tỉ số không vẽ lại.
        return [m.id, old && JSON.stringify(old) === JSON.stringify(m) ? old : m];
      })]);
      if (latest.size === before.size && [...latest].every(([id, m]) => before.get(id) === m)) latest = before;
      else for (const w of watching) w.changed();
    }
  } catch { /* Mất mạng: giữ số đang có, lượt sau hỏi lại. */ } finally { asking = false; }
}

function watch(w: Watch): () => void {
  watching.add(w);
  if (timer === null) {
    timer = setInterval(ask, POLL_MS);
    document.addEventListener("visibilitychange", ask);
  }
  // Gộp mọi ô của trang vào một lượt hỏi đầu tiên.
  queueMicrotask(ask);
  return () => {
    watching.delete(w);
    if (watching.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", ask);
    }
  };
}

export type LiveOf = { id: number; iso: string; confirmed: boolean; /** Bản dựng sẵn đã có kết quả: không cần hỏi nữa. */ done: boolean };
/** Bản mới nhất của một trận từ máy chủ; `undefined` = chưa hỏi hay không cần hỏi. */
export function useLiveMatch({ id, iso, confirmed, done }: LiveOf): LiveMatch | undefined {
  const subscribe = useCallback((changed: () => void) => (done ? () => {} : watch({ id, iso, confirmed, changed })), [id, iso, confirmed, done]);
  return useSyncExternalStore(subscribe, () => (done ? undefined : latest.get(id)), () => undefined);
}
/** Trạng thái đang đá của một trận; null = dùng bản dựng sẵn. */
export const useLive = (match: LiveOf): LiveView | null => liveView(useLiveMatch(match));

const NOTHING: ReadonlyMap<number, LiveMatch> = new Map();
/** Trạng thái mới nhất của nhiều trận cùng lúc, kể cả trận chưa hiện trên màn hình. `matches` phải là cùng một mảng giữa các lần vẽ. */
export function useLiveAll(matches: readonly LiveOf[]): ReadonlyMap<number, LiveMatch> {
  const subscribe = useCallback((changed: () => void) => {
    const stops = matches.filter((m) => !m.done).map((m) => watch({ id: m.id, iso: m.iso, confirmed: m.confirmed, changed }));
    return () => stops.forEach((stop) => stop());
  }, [matches]);
  return useSyncExternalStore(subscribe, () => latest, () => NOTHING);
}

export const LiveDot = () => <span aria-hidden="true" className="pulse-dot inline-block size-2 shrink-0 rounded-full bg-accent align-middle" />;

/** Ô tỉ số: bản dựng sẵn là `children`, đổi sang tỉ số đang đá khi có. */
export function LiveScore({ children, ...match }: LiveOf & { children: ReactNode }) {
  const live = useLive(match);
  // `key` theo tỉ số: tỉ số đổi thì phần tử mới, hiệu ứng nảy chạy lại.
  return live?.score ? <span key={live.score.join("-")} className="score-pop inline-block">{live.score[0]}–{live.score[1]}</span> : <>{children}</>;
}

/** Dòng trạng thái: `children` khi chưa có gì mới. */
export function LiveStatus({ locale, tail = " · ", children, ...match }: LiveOf & { locale: Locale; tail?: string; children: ReactNode }) {
  const live = useLive(match);
  if (!live) return <>{children}</>;
  return <span className="font-semibold text-neutral-900">{live.kind !== "done" && <><LiveDot />{" "}</>}{LIVE_TEXT[locale][live.kind]}{tail}</span>;
}

/** Đọc cho người dùng trình đọc màn hình khi tỉ số đổi. Chỉ đặt ở trang trận, nơi có đúng một trận đang theo dõi. */
export function LiveAnnounce({ locale, ...match }: LiveOf & { locale: Locale }) {
  const live = useLive(match);
  return <span aria-live="polite" className="sr-only">{live?.score ? LIVE_TEXT[locale].said(...live.score) : ""}</span>;
}
