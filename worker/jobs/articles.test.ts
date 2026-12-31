import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

// Chạy đúng lệnh mà lượt nạp chạy, với một máy chủ giả thay cho Supabase và trang. Trận, đội và bài đều là giả.
const JOB = join(import.meta.dirname, "articles.ts");
const text = "Đội chủ nhà tiếp đội khách trong một trận giả chỉ dùng để thử lệnh nhập bài.";
const article = (match_id: number, lang: string) => ({
  match_id, lang, slug: `bai-thu-${match_id}-${lang}`, title: "Nhận định thử: đội chủ nhà tiếp đội khách", summary: text, answer_box: text,
  sections: [{ layer: "data", heading: "Hai đội đang ở đâu", text }], facts: [{ label: "Hạng của Đội thử", value: "18" }],
  faq: [{ q: "Hỏi một?", a: "Đáp một." }], sources: "Nguồn thử | https://example.com", seo_title: "Nhận định thử", seo_description: text,
});
type Row = { kind?: string; match_id: number; lang: string; status: string };

async function runImport(files: Record<string, unknown>, rows: Row[], stop = "", command = "import") {
  const dir = mkdtempSync(join(tmpdir(), "bai-cho-")), asked: string[] = [];
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), typeof body === "string" ? body : JSON.stringify(body));
  const server = createServer((req, res) => {
    const url = new URL(req.url!, "http://x"), q = url.searchParams, path = url.pathname;
    asked.push(path);
    const send = (body: unknown) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(body)); };
    if (path === "/rest/v1/articles" && q.get("kind") === "in.(preview,recap)") {
      const ids = q.get("match_id")!.replace(/^in\.\(|\)$/g, "").split(",").map(Number), status = q.get("status");
      return send(rows.filter((r) => ids.includes(r.match_id) && (!status || status === `eq.${r.status}`)).map((r) => ({ kind: "preview", ...r })));
    }
    // Bài đang đăng để so trùng: đúng bài trong tệp, như thật.
    if (path === "/rest/v1/articles") return send(rows.filter((r) => r.status === "published").map((r) => ({ lang: r.lang, title: article(r.match_id, r.lang).title, body: { answer_box: text, sections: [{ layer: "data", heading: "Hai đội đang ở đâu", paragraphs: [text] }], key_numbers: [], faq: [] } })));
    if (path === "/rest/v1/teams") return send([{ name_en: "Đội thử", short_name: "Đội thử" }]);
    if (path === "/rest/v1/matches") return send([{ id: Number(q.get("id")!.slice(3)), kickoff_at: new Date(Date.now() + 48 * 3_600_000).toISOString(), status: "scheduled", kickoff_confirmed: true, home: { name_en: "Đội thử", short_name: null }, away: { name_en: "Đội khách", short_name: null }, season: { competition: { slug_en: "premier-league" } } }]);
    if (path === "/goi-y-du-kien") return send({ facts: [{ label: "Hạng của Đội thử", value: "19" }], numbers: [{ kickoff_at: "2026-12-28T15:00:00Z", table: true, forecast: null, meetings: [], sides: [] }] });
    res.statusCode = 500; send({ message: `không chờ đường dẫn ${path}` });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const out = await new Promise<string>((done, fail) => execFile(process.execPath, ["--experimental-strip-types", JOB, command, dir], { env: { ...process.env, SUPABASE_URL: url, SITE_URL: url, SUPABASE_SERVICE_ROLE_KEY: "khoa-gia", DUNG_BAI_MAY: stop } }, (e, stdout, stderr) => (e ? fail(new Error(stdout + stderr)) : done(stdout))));
    return { out: out.replaceAll(`${dir}/`, ""), asked };
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
}

test("nhập bài: trận đã có bài cùng ngôn ngữ thì bỏ qua trước cổng, không cảnh báo, không gửi gì", async () => {
  const states = { draft: "bản nháp", submitted: "chờ duyệt", changes_requested: "cần sửa", approved: "đã duyệt", published: "đã đăng", withdrawn: "đã gỡ" };
  const rows = Object.keys(states).map((status, i) => ({ match_id: i + 1, lang: "vi", status }));
  const { out, asked } = await runImport(Object.fromEntries(rows.map((r) => [`${r.match_id}-vi.json`, article(r.match_id, "vi")])), rows);
  assert.equal(out, [...Object.values(states).map((s, i) => `${i + 1}-vi.json: trận ${i + 1} đã có bài nhận định vi (${s}), bỏ qua`), "Không có bài nào mới.", ""].join("\n"));
  assert.deepEqual(asked, ["/rest/v1/articles"]);
});

test("nhập bài: bài mới không qua cổng vẫn cảnh báo, kể cả khi trận đã có bài ở ngôn ngữ kia", async () => {
  const { out, asked } = await runImport({ "1-en.json": article(1, "en"), "1-vi.json": article(1, "vi"), "hong.json": "{" }, [{ match_id: 1, lang: "vi", status: "published" }]);
  assert.match(out, /^1-vi\.json: trận 1 đã có bài nhận định vi \(đã đăng\), bỏ qua$/m);
  assert.match(out, /^::warning::1-en\.json: KHÔNG QUA$/m);
  assert.match(out, /^::warning::hong\.json: KHÔNG QUA\n {2}- không đọc được JSON/m);
  assert.equal(out.match(/::warning::/g)!.length, 2);
  assert.ok(!asked.some((p) => p.includes("/rpc/")), "bài không qua cổng thì không gửi lên");
});

test("nhập bài sau trận: bài nhận định của cùng trận không chặn nó; đã có bài sau trận, kể cả đã gỡ, thì bỏ qua", async () => {
  const { out, asked } = await runImport({ "1-vi.json": { ...article(1, "vi"), kind: "recap" }, "2-vi.json": { ...article(2, "vi"), kind: "recap" } }, [{ match_id: 1, lang: "vi", status: "published" }, { kind: "recap", match_id: 2, lang: "vi", status: "withdrawn" }]);
  assert.match(out, /^2-vi\.json: trận 2 đã có bài sau trận vi \(đã gỡ\), bỏ qua$/m);
  // Trận 1 trong máy chủ giả chưa đá: cổng của bài sau trận chặn đúng lý do.
  assert.match(out, /^::warning::1-vi\.json: KHÔNG QUA\n {2}- trận ở trạng thái scheduled, chưa viết được bài sau trận/m);
  assert.ok(!asked.some((p) => p.includes("/rpc/")));
});

test("nút dừng bài máy: đặt DUNG_BAI_MAY thì không đọc, không gửi gì; để trống hay false thì chạy như thường", async () => {
  const files = { "1-vi.json": article(1, "vi") };
  for (const command of ["import", "import-finance"]) for (const stop of ["true", "TRUE ", "1", "co"]) {
    const { out, asked } = await runImport(files, [], stop, command);
    assert.match(out, /^::warning::Đang dừng bài máy soạn/, `${command} ${stop}`);
    assert.deepEqual(asked, []);
  }
  for (const stop of ["", "false", "0"]) assert.ok((await runImport(files, [], stop)).asked.length > 0, stop);
});

test("nút dừng có mặt ở mọi bước workflow tự đăng bài", () => {
  const dir = join(import.meta.dirname, "../../.github/workflows");
  const steps = readdirSync(dir).flatMap((f) => readFileSync(join(dir, f), "utf8").split(/\n {6}- /).filter((step) => /articles -- import/.test(step)));
  assert.equal(steps.length, 2);
  for (const step of steps) assert.match(step, /DUNG_BAI_MAY: \$\{\{ vars\.DUNG_BAI_MAY \|\| secrets\.DUNG_BAI_MAY \}\}/);
});
