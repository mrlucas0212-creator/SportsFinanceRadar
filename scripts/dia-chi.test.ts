import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type RequestListener } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

const host = (t: TestContext, answer: RequestListener) => new Promise<string>((ok) => {
  const server = createServer(answer).listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${(server.address() as { port: number }).port}`));
  t.after(() => server.close());
});
const site: RequestListener = (q, r) => r.end(q.url === "/status.json" ? '{"built_at":"x"}' : "");
async function pick(want: string, old: string) {
  const file = join(mkdtempSync(join(tmpdir(), "dia-chi-")), "env");
  writeFileSync(file, "");
  const out = await new Promise<{ code: number; text: string }>((ok) => execFile("bash", ["scripts/dia-chi.sh"], { env: { PATH: process.env.PATH, NODE_ENV: "test", GITHUB_ENV: file, WANT: want, OLD: old, SCHEME: "http", WAIT: "0" } },
    (error, stdout, stderr) => ok({ code: error ? 1 : 0, text: stdout + stderr })));
  return { ...out, env: readFileSync(file, "utf8") };
}

test("chưa có tên miền riêng thì dùng địa chỉ cũ, không chuyển hướng", async (t) => {
  const old = await host(t, site);
  assert.equal((await pick("", old)).env, `SITE_URL=${old}\nSITE_HOME=\n`);
});

test("tên miền đã trỏ về trang thì dùng tên miền, bỏ dấu / cuối", async (t) => {
  const old = await host(t, site), home = await host(t, site);
  assert.equal((await pick(`${home}/`, old)).env, `SITE_URL=${home}\nSITE_HOME=${home}\n`);
});

test("tên miền chưa trỏ hoặc trỏ sang trang khác thì giữ địa chỉ cũ và cảnh báo", async (t) => {
  const old = await host(t, site), other = await host(t, (_, r) => r.end("trang của người khác"));
  const got = await pick(other, old);
  assert.equal(got.env, `SITE_URL=${old}\nSITE_HOME=\n`);
  assert.match(got.text, /::warning::/);
});

test("đang dùng tên miền mà tên miền hỏng thì báo đỏ, không lặng lẽ quay về địa chỉ cũ", async (t) => {
  const home = await host(t, (_, r) => r.writeHead(503).end());
  const old = await host(t, (q, r) => r.writeHead(301, { location: home + q.url }).end());
  const got = await pick(home, old);
  assert.equal(got.code, 1);
  assert.equal(got.env, "");
});

test("địa chỉ sai dạng thì báo đỏ", async (t) => {
  const old = await host(t, site);
  for (const bad of ["sportsfinanceradar.com", "http://a.com/vi", "http://a.com b"]) assert.equal((await pick(bad, old)).code, 1);
});
