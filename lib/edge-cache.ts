/**
 * Lớp đệm đặt trước Next.js ở máy chủ biên, dùng Cache API có sẵn và miễn phí của Workers (không KV, R2 hay dịch vụ nào có thể tính tiền).
 * Trang đã có người mở thì trả lại ngay, không dựng lại và không hỏi cơ sở dữ liệu. Mỗi bản triển khai có kho riêng, nên số liệu mới lên là đệm cũ hết hiệu lực.
 * Hàm thuần: mọi thứ của Workers do nơi gọi (`edge/index.js`) đưa vào.
 */
const PAGE_TTL = 3600;
/** Trang bài và kho tri thức đổi khi ban biên tập đăng hay gỡ, không qua triển khai: chỉ giữ một phút. */
const EDITORIAL_TTL = 60;
/** Tỉ số đang đá: phải bằng `LIVE_TTL` trong lib/live.ts (bài thử giữ hai số khớp nhau). */
const SCORES_TTL = 20;
/** Quá hạn vẫn cất thêm một ngày, chỉ để dùng khi dựng trang bị lỗi (ví dụ Supabase ngừng). */
const SPARE = 86_400;

const EDITORIAL = /^\/(vi\/(tin-tuc|tac-gia|kien-thuc|chuyen-muc)|en\/(news|authors|knowledge))(\/|$)|^\/(rss|rss\.en|news-sitemap)\.xml$/;
const PAGE = /^\/(vi|en)(\/|$)|^\/sitemap\.xml$/;

/** Số giây được giữ; null = luôn để Next xử lý. */
export function ttlOf(path: string): number | null {
  if (/^\/(vi|en)\/quan-tri(\/|$)/.test(path)) return null;
  if (path === "/truc-tiep.json") return SCORES_TTL;
  return EDITORIAL.test(path) ? EDITORIAL_TTL : PAGE.test(path) ? PAGE_TTL : null;
}

/** Tham số mạng xã hội và quảng cáo gắn vào liên kết, không đổi nội dung. Không bỏ thì mỗi người bấm từ Facebook là một lần dựng trang. */
const TRACKING = /^(utm_.*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|ttclid|twclid|igshid|igsh|li_fat_id|yclid|zarsrc|mc_[ce]id|_gl|_ga|ref_src|mibextid|srsltid)$/i;
export function cleanUrl(raw: string): URL {
  const url = new URL(raw);
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  url.searchParams.sort();
  url.hash = "";
  return url;
}

/** Các tiêu đề làm Next trả nội dung khác nhau cho cùng một đường dẫn. Có mặt trong khoá đệm, nên bản này không bao giờ đè lên bản kia. */
const VARIANTS = ["rsc", "next-router-prefetch", "next-router-segment-prefetch", "next-router-state-tree", "next-url"];

async function keyOf(request: Request, url: URL, version: string): Promise<Request> {
  const variant = VARIANTS.map((h) => request.headers.get(h) ?? "").join("\n");
  const key = new URL(url);
  key.searchParams.set("__ban", version);
  if (variant.trim()) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(variant));
    key.searchParams.set("__dang", [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  }
  return new Request(key);
}

const AT = "x-dem-luc", ORIGINAL = "x-dem-goc", VARY = "x-dem-vary";
/** Trình duyệt và công cụ kiểm thấy trang lấy từ đâu. */
export const STATE = "x-dem";

export type Store = Pick<Cache, "match" | "put" | "delete">;
export type Deps = {
  store: Store;
  /** Next.js qua OpenNext. */
  render: (request: Request) => Promise<Response>;
  /** Mã bản triển khai. */
  version: string;
  waitUntil: (work: Promise<unknown>) => void;
  now?: () => number;
};

const skip = (request: Request) =>
  request.method !== "GET" || request.headers.has("authorization") || request.headers.has("range") || /(^|;\s*)__(prerender_bypass|next_preview_data)=/.test(request.headers.get("cookie") ?? "");

/** Bỏ nội dung không dùng. Không chờ: luồng đã tách đôi chỉ huỷ xong khi cả hai nhánh cùng huỷ. */
const drop = (res: Response) => { res.body?.cancel().catch(() => {}); };

const storable = (res: Response) => res.status === 200 && !res.headers.has("set-cookie");

function forStore(res: Response, ttl: number, at: number): Response {
  const headers = new Headers(res.headers);
  headers.set(ORIGINAL, headers.get("cache-control") ?? "");
  headers.set(VARY, headers.get("vary") ?? "");
  headers.delete("vary"); // Khoá đệm đã tách theo từng tiêu đề.
  headers.set("cache-control", `public, max-age=${ttl + SPARE}`);
  headers.set(AT, String(at));
  return new Response(res.body, { status: 200, headers });
}

function fromStore(res: Response, state: string): Response {
  const headers = new Headers(res.headers);
  for (const [saved, name] of [[ORIGINAL, "cache-control"], [VARY, "vary"]] as const) {
    const value = headers.get(saved);
    if (value) headers.set(name, value); else headers.delete(name);
    headers.delete(saved);
  }
  for (const name of [AT, "age", "cf-cache-status", "expires"]) headers.delete(name);
  headers.set(STATE, state);
  return new Response(res.body, { status: 200, headers });
}

/** Các trang đang được làm mới ở tiến trình này: nhiều người mở cùng lúc thì chỉ một lượt dựng lại. */
const refreshing = new Set<string>();

export async function serve(request: Request, { store, render, version, waitUntil, now = Date.now }: Deps): Promise<Response> {
  const url = cleanUrl(request.url);
  const ttl = skip(request) ? null : ttlOf(url.pathname);
  if (ttl === null) return render(request);
  const clean = url.href === request.url ? request : new Request(url, request);
  const key = await keyOf(clean, url, version);
  // Kho đệm hỏng thì trang vẫn phải chạy như khi không có đệm.
  const kept = await store.match(key).catch(() => undefined);
  const age = kept ? (now() - Number(kept.headers.get(AT))) / 1000 : Infinity;
  const save = (res: Response) => store.put(key, forStore(res, ttl, now())).catch(() => {});

  if (kept && age < ttl) {
    // Quá nửa hạn: trả bản đang có, dựng bản mới ở phía sau, để trang đông người xem không ai phải chờ.
    if (age > ttl / 2 && !refreshing.has(key.url)) {
      refreshing.add(key.url);
      waitUntil((async () => {
        try {
          const res = await render(clean);
          if (storable(res)) await save(res);
          else {
            drop(res);
            if (res.status < 500) await store.delete(key); // Bài vừa gỡ hay chuyển đường dẫn.
          }
        } catch { /* Giữ bản đang có; hết hạn thì lượt sau dựng lại. */ } finally { refreshing.delete(key.url); }
      })());
    }
    return fromStore(kept, "HIT");
  }

  let res: Response;
  try {
    res = await render(clean);
  } catch (error) {
    if (kept) return fromStore(kept, "STALE");
    throw error;
  }
  if (res.status >= 500 && kept) {
    drop(res);
    return fromStore(kept, "STALE");
  }
  if (kept) drop(kept);
  if (storable(res)) {
    waitUntil(save(res.clone()));
    const out = new Response(res.body, res);
    out.headers.set(STATE, "MISS");
    return out;
  }
  if (kept && res.status < 500) waitUntil(store.delete(key).catch(() => false));
  return res;
}
