import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { LIVE_PATH, LIVE_TTL } from "./live.ts";
import { GAMES_TTL } from "./sports.ts";
import { cleanUrl, isJunk, serve, STATE, ttlOf, type Deps, type Store } from "./edge-cache.ts";
import { PAGE_PARAM } from "./news-view.ts";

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
  assert.equal(ttlOf("/goi-y-du-kien"), 60);
  assert.equal(ttlOf(LIVE_PATH), LIVE_TTL);
  assert.equal(ttlOf("/ti-so-mon/v-league-1"), GAMES_TTL);
  assert.equal(ttlOf("/ti-so-mon/a/b"), null);
  for (const p of ["/vi/quan-tri", "/en/quan-tri", "/status.json", "/kiem-bai.json", "/_next/image", "/", "/robots.txt", "/video"]) assert.equal(ttlOf(p), null, p);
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
  assert.equal(cleanUrl(`${H}/vi?b=2&a=1&gclid=x`).search, "");
  assert.equal(cleanUrl(`${H}/goi-y-du-kien?team=2&match=1&x=3`).search, "?match=1&team=2");
  assert.deepEqual([cleanUrl(`${H}/vi?_rsc=ab`).search, cleanUrl(`${H}/vi?_rsc=ab&z=1`, true).search], ["", "?_rsc=ab"]);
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

test("tham số bịa không ép được máy chủ dựng lại trang; quản trị giữ nguyên tham số", async () => {
  const s = setup((_, n) => page(n));
  await s.open("/vi/bang-diem");
  for (const q of ["?x=1", "?x=2", "?giai=a&b=c"]) assert.equal((await s.open(`/vi/bang-diem${q}`)).state, "HIT");
  await s.open("/vi/quan-tri?mo=5");
  assert.equal(s.seen.at(-1)!.url, `${H}/vi/quan-tri?mo=5`);
});

test("tệp nào ở máy chủ đọc tham số thì phải có trong danh sách của lớp đệm", () => {
  const readers = globSync("app/**/*.{ts,tsx}").filter((f) => /searchParams/.test(readFileSync(f, "utf8"))).sort();
  assert.deepEqual(readers, ["app/[locale]/authors/[slug]/page.tsx", "app/[locale]/news/page.tsx", "app/[locale]/tac-gia/[slug]/page.tsx", "app/[locale]/tin-tuc/page.tsx", "app/goi-y-du-kien/route.ts"]);
  const names = /FILTER_PARAM[^=]*= \{ vi: "(\w+)", en: "(\w+)" \}/.exec(readFileSync("components/Articles.tsx", "utf8"))!;
  assert.equal(cleanUrl(`${H}/vi/tin-tuc?${names[1]}=a`).search, `?${names[1]}=a`);
  assert.equal(cleanUrl(`${H}/en/news?${names[2]}=a`).search, `?${names[2]}=a`);
  for (const path of ["/vi/tin-tuc", "/vi/tac-gia/ban-bien-tap"]) assert.equal(cleanUrl(`${H}${path}?${PAGE_PARAM.vi}=2&x=1`).search, `?${PAGE_PARAM.vi}=2`);
  for (const path of ["/en/news", "/en/authors/ban-bien-tap"]) assert.equal(cleanUrl(`${H}${path}?${PAGE_PARAM.en}=2&x=1`).search, `?${PAGE_PARAM.en}=2`);
});

test("đường dẫn máy quét: trả 404 ngay, không chạm Next; đường dẫn thật thì không", async () => {
  const s = setup((_, n) => page(n));
  for (const p of ["/wp-login.php", "/.env", "/.git/config", "/wp-admin/setup-config.php", "/vi/index.php", "/config.yml"]) assert.equal((await s.open(p)).status, 404, p);
  assert.equal(s.seen.length, 0);
  for (const p of ["/vi", "/.well-known/security.txt", "/robots.txt", "/manifest.webmanifest", "/vi/doi-bong/arsenal/lich.ics", "/_next/static/a.js", "/the/a.png", "/truc-tiep.json", "/vi/tin-tuc/phan-tich-env"]) assert.equal(isJunk(p), false, p);
});

test("mọi phản hồi có tiêu đề bảo mật: trang mới dựng, trang từ đệm, chuyển hướng, quản trị", async () => {
  const s = setup((r) => (r.url.endsWith("/") ? new Response(null, { status: 308, headers: { location: "/vi" } }) : page(1)));
  for (const p of ["/vi", "/vi", "/", "/vi/quan-tri"]) {
    const res = await s.open(p);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff", p);
    assert.match(res.headers.get("content-security-policy")!, /frame-ancestors 'self'/);
  }
  assert.equal((await s.open("/")).headers.get("location"), "/vi");
});

test("có địa chỉ chính thì địa chỉ cũ, www và http đều chuyển về đó, giữ đường dẫn; chưa có thì không chuyển", async () => {
  const s = setup(() => page(1)), home = "https://ten-mien.test";
  const go = (url: string, deps: Deps, init?: RequestInit) => serve(new Request(url, init), deps);
  assert.equal((await go("https://cu.workers.test/vi", s.deps)).status, 200);
  const moved = { ...s.deps, home };
  for (const from of ["https://cu.workers.test", "https://www.ten-mien.test", "http://ten-mien.test"]) {
    const res = await go(`${from}/vi/tin-tuc?muc=x`, moved);
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get("location"), `${home}/vi/tin-tuc?muc=x`);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  }
  assert.equal((await go(`${home}/vi`, moved)).status, 200);
  assert.equal((await go("https://cu.workers.test/api/x", moved, { method: "POST", body: "a" })).status, 200);
  assert.equal((await go("https://cu.workers.test//la.test/x", moved)).headers.get("location"), `${home}//la.test/x`);
});
