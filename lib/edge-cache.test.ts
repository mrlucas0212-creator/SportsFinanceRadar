import assert from "node:assert/strict";
import { test } from "node:test";
import { LIVE_PATH, LIVE_TTL } from "./live.ts";
import { cleanUrl, serve, STATE, ttlOf, type Deps, type Store } from "./edge-cache.ts";

const H = "https://vi-du.test";
function setup(answer: (r: Request, n: number) => Response | Promise<Response>) {
  const kept = new Map<string, Response>();
  const store: Store = {
    match: async (k) => kept.get((k as Request).url)?.clone(),
    put: async (k, v) => { kept.set((k as Request).url, v); },
    delete: async (k) => kept.delete((k as Request).url),
  };
  const seen: Request[] = [];
  const work: Promise<unknown>[] = [];
  let clock = 1_000_000;
  const deps: Deps = { store, version: "b1", now: () => clock, waitUntil: (w) => { work.push(w); }, render: async (r) => { seen.push(r); return answer(r, seen.length); } };
  const open = async (path: string, headers: Record<string, string> = {}, method = "GET") => {
    const res = await serve(new Request(H + path, { headers, method }), deps);
    const text = await res.text();
    await Promise.all(work.splice(0));
    return { status: res.status, text, state: res.headers.get(STATE), headers: res.headers };
  };
  return { deps, open, seen, kept, wait: (s: number) => { clock += s * 1000; } };
}
const page = (n: number, headers: Record<string, string> = {}) => new Response(`ban ${n}`, { headers: { "content-type": "text/html", "cache-control": "s-maxage=300", ...headers } });

test("thời hạn: trang số liệu một giờ, bài viết một phút, quản trị và API không giữ", () => {
  for (const p of ["/vi", "/en", "/vi/tran-dau/a-b", "/en/teams/x", "/sitemap.xml"]) assert.equal(ttlOf(p), 3600, p);
  for (const p of ["/vi/tin-tuc", "/vi/tin-tuc/a", "/en/news/a", "/vi/tac-gia/a", "/en/knowledge", "/vi/kien-thuc/a", "/rss.xml", "/rss.en.xml", "/news-sitemap.xml"]) assert.equal(ttlOf(p), 60, p);
  assert.equal(ttlOf(LIVE_PATH), LIVE_TTL);
  for (const p of ["/vi/quan-tri", "/en/quan-tri", "/goi-y-du-kien", "/status.json", "/kiem-bai.json", "/_next/image", "/", "/robots.txt", "/video"]) assert.equal(ttlOf(p), null, p);
});

test("lượt sau lấy từ đệm, giữ nguyên tiêu đề gốc", async () => {
  const s = setup((_, n) => page(n, { vary: "rsc" }));
  assert.equal((await s.open("/vi")).state, "MISS");
  const again = await s.open("/vi");
  assert.deepEqual([again.state, again.text, s.seen.length], ["HIT", "ban 1", 1]);
  assert.equal(again.headers.get("cache-control"), "s-maxage=300");
  assert.equal(again.headers.get("vary"), "rsc");
  assert.equal([...again.headers.keys()].filter((k) => k.startsWith("x-dem-")).length, 0);
});

test("liên kết từ mạng xã hội dùng chung một bản; tham số thật thì tách", async () => {
  const s = setup((_, n) => page(n));
  await s.open("/vi/tin-tuc");
  assert.equal((await s.open("/vi/tin-tuc?fbclid=abc&utm_source=zalo")).state, "HIT");
  assert.equal((await s.open("/vi/tin-tuc?muc=la-liga&fbclid=1")).state, "MISS");
  assert.equal(s.seen[1]!.url, `${H}/vi/tin-tuc?muc=la-liga`);
  assert.equal(cleanUrl(`${H}/vi?b=2&a=1&gclid=x`).search, "?a=1&b=2");
});

test("dữ liệu chuyển trang (RSC) không bao giờ đè lên bản HTML", async () => {
  const s = setup((r) => page(0, { "x-loai": r.headers.get("rsc") ? "rsc" : "html" }));
  await s.open("/vi", { rsc: "1" });
  const html = await s.open("/vi");
  assert.deepEqual([html.state, html.headers.get("x-loai")], ["MISS", "html"]);
  assert.equal((await s.open("/vi", { rsc: "1", "next-router-segment-prefetch": "/_tree" })).state, "MISS");
  assert.equal((await s.open("/vi", { rsc: "1" })).headers.get("x-loai"), "rsc");
});

test("bản triển khai mới không dùng đệm của bản cũ", async () => {
  const s = setup((_, n) => page(n));
  await s.open("/vi");
  s.deps.version = "b2";
  assert.equal((await s.open("/vi")).text, "ban 2");
});

test("quá nửa hạn thì trả ngay bản đang có và làm mới phía sau; quá hạn thì dựng lại", async () => {
  const s = setup((_, n) => page(n));
  await s.open("/vi/tin-tuc/a");
  s.wait(40);
  assert.equal((await s.open("/vi/tin-tuc/a")).text, "ban 1");
  assert.equal((await s.open("/vi/tin-tuc/a")).text, "ban 2");
  s.wait(61);
  const late = await s.open("/vi/tin-tuc/a");
  assert.deepEqual([late.state, late.text], ["MISS", "ban 3"]);
});

test("bài vừa gỡ: quá một phút là 404, và đệm bị xoá", async () => {
  const s = setup((_, n) => (n === 1 ? page(1) : new Response("khong co", { status: 404 })));
  await s.open("/vi/tin-tuc/a");
  s.wait(61);
  assert.equal((await s.open("/vi/tin-tuc/a")).status, 404);
  assert.equal(s.kept.size, 0);
});

test("404, lỗi, phản hồi có cookie không được giữ", async () => {
  for (const res of [() => new Response("", { status: 404 }), () => new Response("", { status: 500 }), () => page(1, { "set-cookie": "a=1" }), () => new Response(null, { status: 308, headers: { location: "/vi" } })]) {
    const s = setup(res);
    await s.open("/vi/tran-dau/x");
    assert.equal(s.kept.size, 0);
  }
});

test("dựng trang lỗi thì dùng bản cất thay vì trang lỗi", async () => {
  const s = setup((_, n) => { if (n === 1) return page(1); if (n === 2) return new Response("hong", { status: 500 }); throw new Error("mat ket noi"); });
  await s.open("/vi/tin-tuc/a");
  s.wait(600);
  for (let i = 0; i < 2; i++) {
    const res = await s.open("/vi/tin-tuc/a");
    assert.deepEqual([res.status, res.state, res.text], [200, "STALE", "ban 1"]);
  }
});

test("kho đệm hỏng thì trang vẫn chạy", async () => {
  const s = setup((_, n) => page(n));
  const broken = async () => { throw new Error("hong"); };
  Object.assign(s.deps.store, { match: broken, put: broken });
  assert.equal((await s.open("/vi")).status, 200);
});

test("chỉ giữ lượt đọc thường: POST, có quyền, xem trước, tải từng đoạn đều đi thẳng", async () => {
  const s = setup((_, n) => page(n));
  await s.open("/vi", {}, "POST");
  await s.open("/vi", { authorization: "Bearer x" });
  await s.open("/vi", { range: "bytes=0-1" });
  assert.equal(s.kept.size, 0);
});
