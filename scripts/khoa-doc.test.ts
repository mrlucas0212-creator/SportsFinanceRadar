import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const SERVICE = "khoa-service-thu", KEY = createHmac("sha256", SERVICE).update("radar-read-key-v1").digest("hex"), HASH = createHash("sha256").update(KEY).digest("hex");

/** Giả cả cơ sở dữ liệu lẫn trang thật. `sends`: máy chủ web có gửi đúng khoá không. */
async function run(step: "truoc" | "sau", at: { hash: string | null; sends?: boolean; migrated?: boolean }) {
  let hash = at.hash; const puts: unknown[] = [];
  const open = (k: unknown) => hash === null || createHash("sha256").update(String(k ?? "")).digest("hex") === hash;
  const server = createServer(async (q, r) => {
    let body = ""; for await (const c of q) body += c;
    const say = (x: unknown, code = 200) => { r.writeHead(code, { "content-type": "application/json" }); r.end(JSON.stringify(x)); };
    if (q.url!.includes("/ratings")) return say(open(q.headers["x-radar-key"]) ? [{ team_id: 1 }] : []);
    if (q.url!.includes("/predictions")) return say([{ match_id: 9 }, { match_id: 7 }]);
    if (q.url!.includes("/set_web_key")) {
      if (at.migrated === false) return say({}, 404);
      if (q.headers.authorization !== `Bearer ${SERVICE}`) return say({}, 401);
      hash = JSON.parse(body).p_hash; puts.push(hash); return say(null);
    }
    return say({ facts: q.url!.includes("match=9") ? [] : open(at.sends === false ? null : KEY) ? [1, 2, 3] : [1] });
  });
  await new Promise<void>((ok) => server.listen(0, ok));
  const url = `http://localhost:${(server.address() as { port: number }).port}`, env = join(mkdtempSync(join(tmpdir(), "khoa-")), "env");
  const out = await new Promise<{ code: number; text: string }>((ok) => execFile("bash", ["scripts/khoa-doc.sh", step], { env: { PATH: process.env.PATH, NODE_ENV: "test", SUPABASE_URL: url, SUPABASE_ANON_KEY: "doc", SUPABASE_SERVICE_ROLE_KEY: SERVICE, SITE_URL: url, CHO_DEM: "0", GITHUB_ENV: env } as NodeJS.ProcessEnv }, (e, a, b) => ok({ code: e ? Number(e.code) : 0, text: a + b })));
  server.close();
  assert.ok(!out.text.includes(KEY) && !out.text.includes(SERVICE), "in khoá ra nhật ký");
  return { ...out, hash, puts, env: () => readFileSync(env, "utf8") };
}

test("trước khi dựng: đưa khoá cho bước sau; chỉ đăng ký lại khi cơ sở dữ liệu giữ khoá khác", async () => {
  for (const hash of [null, HASH]) { const r = await run("truoc", { hash }); assert.deepEqual([r.code, r.puts, r.env()], [0, [], `RADAR_READ_KEY=${KEY}\n`]); }
  const old = await run("truoc", { hash: "a".repeat(64) });
  assert.deepEqual([old.code, old.puts], [0, [HASH]]);
});

test("sau khi đặt trang: bật khoá khi trang thật vẫn đủ dữ kiện; đã bật thì không làm gì", async () => {
  const on = await run("sau", { hash: null });
  assert.deepEqual([on.code, on.hash], [0, HASH]); assert.match(on.text, /vẫn đủ 3 dữ kiện/);
  const again = await run("sau", { hash: HASH });
  assert.deepEqual([again.code, again.puts], [0, []]);
});

test("trang thật không gửi được khoá thì tự gỡ và báo đỏ; chưa có migration thì bỏ qua", async () => {
  const bad = await run("sau", { hash: null, sends: false });
  assert.deepEqual([bad.code, bad.hash, bad.puts], [1, null, [HASH, null]]); assert.match(bad.text, /đã gỡ/);
  const early = await run("sau", { hash: null, migrated: false });
  assert.deepEqual([early.code, early.hash], [0, null]);
});
