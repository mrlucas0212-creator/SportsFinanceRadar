/**
 * Nhớ kết quả đã đọc trong bộ nhớ của tiến trình, trong `ttl` mili giây. Chỉ giữ giá trị đã xong, không giữ lời hứa đang chờ:
 * trên Cloudflare Workers một lượt xem không được chờ kết nối mạng của lượt xem khác. Lỗi thì không nhớ.
 */
export function remember<T>(ttl: number, load: (key: string) => Promise<T>, now: () => number = Date.now, max = 200): (key?: string) => Promise<T> {
  const kept = new Map<string, { at: number; value: T }>();
  return async (key = "") => {
    const hit = kept.get(key);
    if (hit && now() - hit.at < ttl) return hit.value;
    const value = await load(key);
    if (kept.size >= max) kept.clear();
    kept.set(key, { at: now(), value });
    return value;
  };
}
