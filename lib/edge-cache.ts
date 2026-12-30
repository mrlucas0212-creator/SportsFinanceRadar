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
/** Chi tiết trận đang đá: phải bằng `DETAIL_TTL` trong lib/match-detail.ts. */
const DETAIL_TTL = 45;
/** Trận quanh lúc này của trang đa môn: phải bằng `GAMES_TTL` trong lib/sports.ts. */
const GAMES_TTL = 60;
/** Quá hạn vẫn cất thêm một ngày, chỉ để dùng khi dựng trang bị lỗi (ví dụ Supabase ngừng). */
const SPARE = 86_400;

const EDITORIAL = /^\/(vi\/(tin-tuc|tac-gia|kien-thuc|chuyen-muc)|en\/(news|authors|knowledge))(\/|$)|^\/(rss|rss\.en|news-sitemap)\.xml$/;
const PAGE = /^\/(vi|en)(\/|$)|^\/sitemap\.xml$/;

/** Số giây được giữ; null = luôn để Next xử lý. */
export function ttlOf(path: string): number | null {
  if (/^\/(vi|en)\/quan-tri(\/|$)/.test(path)) return null;
  if (path === "/truc-tiep.json") return SCORES_TTL;
  if (/^\/chi-tiet-tran\/\d{1,9}$/.test(path)) return DETAIL_TTL;
  if (/^\/ti-so-mon\/[a-z0-9-]{1,60}$/.test(path)) return GAMES_TTL;
  if (path === "/goi-y-du-kien") return EDITORIAL_TTL;
  return EDITORIAL.test(path) ? EDITORIAL_TTL : PAGE.test(path) ? PAGE_TTL : null;
}

/**
 * Tham số mà máy chủ thật sự đọc, theo trang. Mọi tham số khác bị bỏ trước khi dựng: nhãn theo dõi của mạng xã hội, hay tham số bịa để ép dựng lại trang.
 * Trang đọc thêm tham số mới ở máy chủ thì phải khai báo ở đây (bài thử quét mã nguồn để nhắc). Tham số chỉ trình duyệt đọc, như `?q=` ở trang tìm kiếm, không cần.
 */
const PARAMS: readonly [RegExp, readonly string[]][] = [
  [/^\/vi\/tin-tuc\/?$/, ["muc", "trang"]],
  [/^\/en\/news\/?$/, ["topic", "page"]],
  [/^\/vi\/tac-gia\/[^/]+\/?$/, ["trang"]],
  [/^\/en\/authors\/[^/]+\/?$/, ["page"]],
  [/^\/goi-y-du-kien$/, ["lang", "match", "team", "after", "live"]],
];
/** `rsc`: lượt chuyển trang của Next kèm tham số `_rsc`, phải giữ để Next nhận ra. */
export function cleanUrl(raw: string, rsc = false): URL {
  const url = new URL(raw);
  const known = PARAMS.find(([path]) => path.test(url.pathname))?.[1] ?? [];
  for (const name of [...url.searchParams.keys()]) if (!known.includes(name) && !(rsc && name === "_rsc")) url.searchParams.delete(name);
  url.searchParams.sort();
  url.hash = "";
  return url;
}

/** Các tiêu đề làm Next trả nội dung khác nhau cho cùng một đường dẫn. Có mặt trong khoá đệm, nên bản này không bao giờ đè lên bản kia. */
const VARIANTS = ["rsc", "next-router-prefetch", "next-router-segment-prefetch", "next-router-state-tree", "next-url"];

/** Đường dẫn máy quét lỗ hổng hay thử. Trang không có tệp nào như vậy: trả lời ngay, khỏi dựng trang 404 đầy đủ. */
const JUNK = /\.(php\d?|phtml|aspx?|jsp|cgi|env|sql|bak|ini|ya?ml|log|zip|tar|gz)(\/|$)|^\/(\.(?!well-known\/)|wp-|cgi-bin|phpmyadmin|vendor\/)/i;
export const isJunk = (path: string) => JUNK.test(path);

/**
 * Tiêu đề bảo mật cho mọi phản hồi. Không giới hạn nguồn mã lệnh (`script-src`): trang giữ trong đệm không mang được mã dùng một lần cho từng lượt xem,
 * và danh sách nguồn ảnh, quảng cáo còn đổi. Không cho trang khác nhúng trang này vào khung; khi làm tiện ích nhúng thì mở riêng đường dẫn đó.
 */
export const SECURITY: readonly [string, string][] = [
  ["content-security-policy", "base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'self'"],
  ["x-frame-options", "SAMEORIGIN"],
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["permissions-policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()"],
  ["strict-transport-security", "max-age=31536000"],
];
function secured(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [name, value] of SECURITY) if (!out.headers.has(name)) out.headers.set(name, value);
  return out;
}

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
  /** Địa chỉ chính, như `https://ten-mien.com`. Trống khi chưa có tên miền riêng. */
  home?: string | undefined;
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

/**
 * Mở bằng địa chỉ cũ (`workers.dev`), `www` hay http thì chuyển về địa chỉ chính, giữ nguyên đường dẫn: máy tìm kiếm chỉ thấy một trang, liên kết đã chia sẻ vẫn chạy.
 * Trình duyệt chỉ nhớ một giờ, nên đổi ý về tên miền thì không ai bị kẹt.
 */
function toHome(request: Request, home: string | undefined): Response | null {
  if (!home || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const url = new URL(request.url);
  if (url.origin === home) return null;
  return new Response(null, { status: 301, headers: { location: home + url.pathname + url.search, "cache-control": "public, max-age=3600" } });
}

export async function serve(request: Request, deps: Deps): Promise<Response> {
  if (isJunk(new URL(request.url).pathname)) return secured(new Response("404", { status: 404, headers: { "content-type": "text/plain", "cache-control": "public, max-age=86400" } }));
  return secured(toHome(request, deps.home) ?? await answer(request, deps));
}

async function answer(request: Request, { store, render, version, waitUntil, now = Date.now }: Deps): Promise<Response> {
  const ttl = skip(request) ? null : ttlOf(new URL(request.url).pathname);
  if (ttl === null) return render(request);
  const url = cleanUrl(request.url, request.headers.has("rsc"));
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
