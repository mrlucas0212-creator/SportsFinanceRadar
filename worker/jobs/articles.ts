// Bài do máy soạn: xếp hàng trận cần bài, kiểm tệp bài, nhập vào hàng chờ duyệt.
//   npm run articles -- queue [thư-mục-bài-chờ]   trận sắp đá chưa có bài nhận định (chỉ đọc, khoá công khai)
//   npm run articles -- check <tệp.json>…         chạy đúng cổng mà lượt nhập sẽ chạy (chỉ đọc, khoá công khai)
//   npm run articles -- import <thư-mục-bài-chờ>  đăng các bài chưa có và qua cổng (cần SUPABASE_SERVICE_ROLE_KEY)
//   npm run articles -- check-finance <tệp.json>…   như trên, cho bài tài chính
//   npm run articles -- import-finance <thư-mục>    đăng các bài tài chính chưa có trên web (cần SUPABASE_SERVICE_ROLE_KEY)
// Bài qua cổng lên web ngay (0051). Chưa chạy 0051 thì bài nằm ở hàng chờ duyệt như 0050.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { fullText } from "../../lib/admin/article.ts";
import type { ArticleBody } from "../../lib/article-check.ts";
import type { Fact, SiteView } from "../../lib/fact-suggest.ts";
import type { SiteNumbers } from "../../lib/fact-read.ts";
import { readLedger, type FinanceSite } from "../../lib/finance-facts.ts";
import { TERMS } from "../../lib/glossary.ts";
import { LEAGUES } from "../../lib/leagues.ts";
import { buildIndicators, fromDb } from "../../lib/indicator-load.ts";
import { financePayload, gate, gateFinance, LEAD_HOURS, machinePayload, parseFinance, parseIncoming, toDraft, type Incoming } from "../../lib/machine-article.ts";

const [command, ...args] = process.argv.slice(2);
const url = process.env.SUPABASE_URL, key = command?.startsWith("import") ? process.env.SUPABASE_SERVICE_ROLE_KEY : (process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY);
const site = (process.env.SITE_URL ?? "https://lucas-sport.radarss.workers.dev").replace(/\/$/, "");
if (!url || !key) throw new Error("Thiếu SUPABASE_URL hoặc khoá Supabase");
const db: SupabaseClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const LANGS = ["vi", "en"] as const;
/** Xếp hàng viết trước chừng này ngày. Con số Radar AI chỉ có sau khi dự đoán khoá (khoảng 96 giờ trước trận). */
const AHEAD_DAYS = 7;
/** Thư mục chờ là dữ liệu từ ngoài: giới hạn số tệp và cỡ tệp mỗi lượt. */
const MAX_FILES = 60, MAX_BYTES = 100_000;

async function read<T>(what: string, query: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error || data === null) throw new Error(`không đọc được ${what}: ${error?.message ?? "rỗng"}`);
  return data;
}

const STATUS: Record<string, string> = { draft: "bản nháp", submitted: "chờ duyệt", changes_requested: "cần sửa", approved: "đã duyệt", published: "đã đăng", withdrawn: "đã gỡ" };

type MatchRow = { id: number; kickoff_at: string; status: string; kickoff_confirmed: boolean; home: { name_en: string; short_name: string | null }; away: { name_en: string; short_name: string | null }; season: { competition: { slug_en: string } } };
const MATCH = "id,kickoff_at,status,kickoff_confirmed,home:teams!matches_home_team_id_fkey(name_en,short_name),away:teams!matches_away_team_id_fkey(name_en,short_name),season:seasons!inner(competition:competitions!inner(slug_en))";

/** Số của trang cho một trận, đúng thứ mà biểu mẫu soạn bài nhận. */
async function siteViews(matchId: number, lang: string): Promise<{ views: SiteView[]; facts: Fact[]; locked: boolean; note?: string }> {
  const res = await fetch(`${site}/goi-y-du-kien?match=${matchId}&lang=${lang}`);
  if (!res.ok) throw new Error(`trang trả ${res.status} cho gợi ý dữ kiện của trận ${matchId}`);
  const body = (await res.json()) as { facts: Fact[]; numbers?: SiteNumbers[]; note?: string };
  const numbers = body.numbers ?? [];
  return { facts: body.facts, views: numbers.map((n) => ({ facts: body.facts, numbers: n })), locked: numbers.some((n) => n.forecast !== null), note: body.note };
}

const filesIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => join(dir, f)).filter((f) => statSync(f).isFile() && statSync(f).size <= MAX_BYTES).slice(0, MAX_FILES) : []);
function load(file: string): { article: Incoming } | { error: string } {
  try { return parseIncoming(JSON.parse(readFileSync(file, "utf8"))); } catch (e) { return { error: `không đọc được JSON (${e instanceof Error ? e.message : String(e)})` }; }
}

const keyOf = (a: { match_id: number; lang: string }) => `${a.match_id}:${a.lang}`;
/** Bài nhận định đã có của các trận này, ở mọi trạng thái (nháp, chờ duyệt, đang đăng, đã gỡ): khoá trận và ngôn ngữ → các trạng thái. */
async function previewsOf(ids: number[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (ids.length === 0) return out;
  const rows = await read("bài đã có", db.from("articles").select("match_id,lang,status").eq("kind", "preview").in("match_id", ids).limit(1000).overrideTypes<{ match_id: number; lang: string; status: string }[], { merge: false }>());
  for (const a of rows) out.set(keyOf(a), [...(out.get(keyOf(a)) ?? []), a.status]);
  return out;
}

/** Chạy cổng cho một tệp. `published`: toàn văn bài đang đăng theo ngôn ngữ, để so trùng. */
async function judge(file: string, names: string[], published: Record<string, string[]>) {
  const parsed = load(file);
  if ("error" in parsed) return { file, ok: false as const, problems: [parsed.error] };
  const a = parsed.article;
  const match = (await db.from("matches").select(MATCH).eq("id", a.match_id).maybeSingle().overrideTypes<MatchRow, { merge: false }>()).data;
  if (!match) return { file, ok: false as const, problems: [`không có trận ${a.match_id}`] };
  if (!LEAGUES.some((l) => l.key === match.season.competition.slug_en)) return { file, ok: false as const, problems: ["trận không thuộc giải có trang riêng"] };
  const s = await siteViews(a.match_id, a.lang);
  if (s.views.length === 0) return { file, ok: false as const, problems: [s.note ?? "trang chưa có số cho trận này"] };
  const draft = toDraft(a, 1, null);
  const verdict = gate(draft, { views: s.views, locked: s.locked, kickoff_at: match.kickoff_at, status: match.status, pair: [match.home.short_name ?? match.home.name_en, match.away.short_name ?? match.away.name_en], names, published: published[a.lang] ?? [], now: Date.now() });
  return { file, ok: verdict.ok, problems: verdict.problems, warnings: verdict.report.warnings, draft, report: verdict.report, article: a };
}

async function context() {
  const teams = await read("đội bóng", db.from("teams").select("name_en,short_name").limit(2000).overrideTypes<{ name_en: string; short_name: string | null }[], { merge: false }>());
  const names = [...new Set([...teams.flatMap((t) => [t.name_en, t.short_name ?? ""]), ...LEAGUES.flatMap((l) => [l.name.vi, l.name.en]), ...TERMS.flatMap((t) => [t.vi.term, t.en.term])].filter(Boolean))];
  const live = await read("bài đang đăng", db.from("articles").select("lang,title,body").eq("status", "published").limit(1000).overrideTypes<{ lang: string; title: string; body: ArticleBody }[], { merge: false }>());
  const published: Record<string, string[]> = {};
  for (const a of live) (published[a.lang] ??= []).push(fullText(a.title, a.body));
  return { names, published };
}

if (command === "queue") {
  const now = Date.now(), from = new Date(now + LEAD_HOURS * 3_600_000).toISOString(), to = new Date(now + AHEAD_DAYS * 86_400_000).toISOString();
  const matches = await read("lịch đấu", db.from("matches").select(MATCH).eq("status", "scheduled").eq("kickoff_confirmed", true).gt("kickoff_at", from).lte("kickoff_at", to).in("season.competition.slug_en", LEAGUES.map((l) => l.key)).order("kickoff_at").limit(300).overrideTypes<MatchRow[], { merge: false }>());
  const ids = matches.map((m) => m.id);
  const have = new Set((await previewsOf(ids)).keys());
  // Bài đã nằm trong thư mục chờ thì coi như đã viết, dù chưa nhập.
  for (const f of args[0] ? filesIn(args[0]) : []) { const p = load(f); if ("article" in p) have.add(keyOf(p.article)); }
  const locked = new Set((ids.length ? await read("dự đoán", db.from("predictions").select("match_id").eq("source", "model").in("match_id", ids).limit(2000).overrideTypes<{ match_id: number }[], { merge: false }>()) : []).map((p) => Number(p.match_id)));
  const queue = matches.map((m) => ({
    match_id: m.id, league: m.season.competition.slug_en, kickoff_at: m.kickoff_at, home: m.home.short_name ?? m.home.name_en, away: m.away.short_name ?? m.away.name_en, radar_ai: locked.has(m.id),
    missing: LANGS.filter((l) => !have.has(`${m.id}:${l}`)), facts: LANGS.map((l) => `${site}/goi-y-du-kien?match=${m.id}&lang=${l}`),
  })).filter((q) => q.missing.length > 0);
  console.log(JSON.stringify({ built_at: new Date(now).toISOString(), note: "radar_ai=false: dự đoán chưa khoá, bài chưa được có lớp mô hình; nên chờ tới khi khoá rồi mới viết.", queue }, null, 2));
} else if (command === "check" || command === "import") {
  let files = command === "import" ? filesIn(args[0] ?? "") : args;
  if (files.length === 0) { console.log(command === "import" ? "Không có bài chờ nào." : "Chưa chỉ tệp nào để kiểm."); process.exit(0); }
  if (command === "import") {
    // Trận đã có bài thì bỏ qua trước cổng: tệp cũ nằm lại trên nhánh chờ đương nhiên trùng với chính bài đã đăng.
    // Tính cả bài đã gỡ, để bài người ta rút xuống không tự lên lại; muốn sửa hay đăng lại thì làm ở trang quản trị.
    const loaded = files.map((file) => ({ file, p: load(file) }));
    const have = await previewsOf([...new Set(loaded.flatMap(({ p }) => ("article" in p ? [p.article.match_id] : [])))]);
    files = loaded.flatMap(({ file, p }) => {
      const states = "article" in p ? have.get(keyOf(p.article)) : undefined;
      if (!states || !("article" in p)) return [file];
      console.log(`${file}: trận ${p.article.match_id} đã có bài nhận định ${p.article.lang} (${states.map((s) => STATUS[s] ?? s).join(", ")}), bỏ qua`);
      return [];
    });
    if (files.length === 0) { console.log("Không có bài nào mới."); process.exit(0); }
  }
  const { names, published } = await context();
  let bad = 0;
  for (const file of files) {
    try {
      const r = await judge(file, names, published);
      if (!r.ok) {
        bad++;
        // Bài của trận đã qua chỉ là tệp cũ chưa dọn; không phải điều cần người xem.
        const stale = r.problems.some((p) => /không còn nhận bài|còn dưới/.test(p));
        console.log(`${command === "import" && !stale ? "::warning::" : ""}${file}: KHÔNG QUA\n${r.problems.map((p) => `  - ${p}`).join("\n")}`);
        continue;
      }
      for (const w of r.warnings ?? []) console.log(`  (nên xem) ${w.where}: ${w.message}`);
      if (command === "check") { console.log(`${file}: QUA CỔNG (${r.draft!.facts.length} dữ kiện khớp trang)`); continue; }
      const { data, error } = await db.rpc("article_machine_submit", { p: machinePayload(r.draft!, r.report!) });
      // Cơ sở dữ liệu chưa có 0050: nói rõ một lần rồi thôi, không báo đỏ.
      if (error?.code === "PGRST202") { console.log("::warning::Chưa chạy migration 0050 nên chưa nhập được bài máy soạn."); break; }
      if (error) { bad++; console.log(`::warning::${file}: cơ sở dữ liệu từ chối: ${error.message}`); continue; }
      console.log(data === null ? `${file}: trận đã có bài nhận định ${r.article!.lang}, bỏ qua` : `${file}: đã đăng, bài số ${data}`);
    } catch (e) {
      bad++;
      console.log(`${command === "import" ? "::warning::" : ""}${file}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  // Kiểm tay thì báo lỗi bằng mã thoát; lượt nhập tự động thì không làm hỏng cả lượt nạp vì một bài.
  if (command === "check" && bad > 0) process.exitCode = 1;
} else if (command === "check-finance" || command === "import-finance") {
  const importing = command === "import-finance", files = importing ? filesIn(args[0] ?? "") : args;
  const { names, published } = await context();
  // Bài đã có (kể cả bài đã rút) thì bỏ qua trước khi kiểm: số trong bài cũ đương nhiên không còn mới.
  const slugs = new Set(importing ? (await read("bài tài chính đã có", db.from("articles").select("lang,slug").eq("kind", "finance").limit(1000).overrideTypes<{ lang: string; slug: string }[], { merge: false }>())).map((a) => `${a.lang}:${a.slug}`) : []);
  const todo = files.flatMap((file) => { let raw: unknown = null; try { raw = JSON.parse(readFileSync(file, "utf8")); } catch { /* parseFinance báo */ } const p = parseFinance(raw); return "article" in p && slugs.has(`${p.article.lang}:${p.article.slug}`) ? [] : [{ file, p }]; });
  if (todo.length === 0) { console.log("Không có bài tài chính nào mới."); process.exit(0); }
  // Xác suất Radar AI lấy từ sổ cái công khai: đúng con số ai cũng tự kiểm được.
  execFileSync("git", ["fetch", "-q", "origin", "so-cai"]);
  const ledger = ["cau-hoi-fed.csv", "cau-hoi-tai-chinh.csv", "cau-hoi-lam-phat.csv"].flatMap((f) => readLedger(execFileSync("git", ["show", `FETCH_HEAD:${f}`], { encoding: "utf8" })));
  const site: FinanceSite = { items: buildIndicators(await fromDb(db), "live"), ledger, now: Date.now() };
  for (const { file, p } of todo) {
    const r = "error" in p ? { ok: false as const, problems: [p.error] } : gateFinance(p.article, site, names, published[p.article.lang] ?? []);
    if (!r.ok || "error" in p) { if (!importing) process.exitCode = 1; console.log(`${importing ? "::warning::" : ""}${file}: KHÔNG QUA\n${r.problems.map((x) => `  - ${x}`).join("\n")}`); continue; }
    for (const w of r.report.warnings) console.log(`  (nên xem) ${w.where}: ${w.message}`);
    if (!importing) { console.log(`${file}: QUA CỔNG (điểm ${r.report.score!.total})\n${r.draft.facts.map((f) => `    ${f.label}: ${f.value}`).join("\n")}`); continue; }
    const { data, error } = await db.rpc("article_machine_finance_submit", { p: financePayload(p.article.topic, r.draft, r.report) });
    if (error?.code === "PGRST202") { console.log("::warning::Chưa chạy migration 0059 nên chưa đăng được bài tài chính."); break; }
    console.log(error ? `::warning::${file}: cơ sở dữ liệu từ chối: ${error.message}` : data === null ? `${file}: chủ đề đã có bài ${p.article.lang}, bỏ qua` : `${file}: đã đăng, bài số ${data}`);
  }
} else {
  throw new Error("Dùng: articles queue [thư-mục] | check <tệp…> | import <thư-mục> | check-finance <tệp…> | import-finance <thư-mục>");
}
