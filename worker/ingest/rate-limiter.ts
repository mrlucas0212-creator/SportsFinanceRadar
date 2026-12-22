export class QuotaExceeded extends Error {}

export type RateLimits = { per_minute: number; per_day: number };
export type Clock = { now: () => number; sleep: (ms: number) => Promise<void> };

const systemClock: Clock = { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

/**
 * Cho từng lời gọi đi qua một cửa: lần lượt, cách đều nhau, và dừng hẳn khi hết hạn mức ngày (tính theo ngày UTC).
 * Gọi song song bao nhiêu cũng được xếp hàng, nên không thể vượt hạn mức phút do vô ý.
 * Chỉ bảo vệ trong một tiến trình: mỗi khoá API chỉ được dùng bởi một worker.
 */
export function createRateLimiter(limits: RateLimits, usedToday = 0, clock: Clock = systemClock): () => Promise<void> {
  if (!(limits.per_minute > 0) || !(limits.per_day > 0) || !(usedToday >= 0)) throw new Error("Hạn mức không hợp lệ");
  const gap = Math.ceil(60_000 / limits.per_minute);
  const dayOf = (t: number) => Math.floor(t / 86_400_000);
  let day = dayOf(clock.now());
  let used = usedToday;
  // Tiến trình vừa khởi động lại không biết lần gọi trước cách đây bao lâu, nên chờ đủ một nhịp.
  let last = clock.now();
  let queue: Promise<void> = Promise.resolve();

  const pass = async () => {
    const wait = last + gap - clock.now();
    if (wait > 0) await clock.sleep(wait);
    const today = dayOf(clock.now());
    if (today !== day) {
      day = today;
      used = 0;
    }
    if (used >= limits.per_day) throw new QuotaExceeded(`Hết ${limits.per_day} lượt gọi của ngày`);
    used += 1;
    last = clock.now();
  };
  return () => {
    const turn = queue.then(pass);
    queue = turn.catch(() => undefined);
    return turn;
  };
}
