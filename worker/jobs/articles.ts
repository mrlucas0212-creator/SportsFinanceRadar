// Bài do máy soạn: xếp hàng trận cần bài, kiểm tệp bài, đăng bài qua cổng.
//   npm run articles -- queue [thư-mục-bài-chờ]   trận sắp đá chưa có bài nhận định (chỉ đọc, khoá công khai)
//   npm run articles -- queue-recap [thư-mục]     trận vừa xong đáng có bài sau trận (chỉ đọc, khoá công khai)
//   npm run articles -- check <tệp.json>…         chạy đúng cổng mà lượt nhập sẽ chạy (chỉ đọc, khoá công khai)
//   npm run articles -- import <thư-mục-bài-chờ>  đăng các bài chưa có và qua cổng (cần SUPABASE_SERVICE_ROLE_KEY)
//   npm run articles -- check-finance <tệp.json>…   như trên, cho bài tài chính
//   npm run articles -- import-finance <thư-mục>    đăng các bài tài chính chưa có trên web (cần SUPABASE_SERVICE_ROLE_KEY)
// Bài qua cổng lên web ngay (0051). Chưa chạy 0051 thì bài nằm ở hàng chờ duyệt như 0050.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasBigTeam } from "../../lib/big-teams.ts";
import { recapIdeas, type DeskItem, type DoneMatch } from "../../lib/admin/desk.ts";
import { fullText } from "../../lib/admin/article.ts";
import type { ArticleBody } from "../../lib/article-check.ts";
import type { Fact, SiteView } from "../../lib/fact-suggest.ts";
import type { SiteNumbers } from "../../lib/fact-read.ts";
import { readLedger, type FinanceSite } from "../../lib/finance-facts.ts";
import { articlePath } from "../../lib/article-view.ts";
import { TERMS } from "../../lib/glossary.ts";
import type { LockedForecast, Score } from "../../lib/fact-suggest.ts";
import { isFeatured, LEAGUES } from "../../lib/leagues.ts";
import { PREVIEW_PICKS, rankPreviews, watchReason } from "../../lib/preview-queue.ts";
import { inForce } from "../../lib/lock-in-force.ts";
import { buildIndicators, fromDb } from "../../lib/indicator-load.ts";
import { financePayload, gate, gateFinance, LEAD_HOURS, machinePayload, parseFinance, parseIncoming, RECAP_DAYS, toDraft, type Incoming } from "../../lib/machine-article.ts";

const [command, ...args] = process.argv.slice(2);
// Nút dừng bài máy: đặt `DUNG_BAI_MAY` ở Settings → Secrets and variables → Actions là không bài mới nào tự lên web, kể cả bài đã nằm sẵn ở nhánh chờ.
// Chỉ để trống, `false`, `0` hay `no` mới là không dừng: gõ gì khác, kể cả gõ nhầm, đều dừng cho chắc.
const stop = (process.env.DUNG_BAI_MAY ?? "").trim().toLowerCase();
if (command?.startsWith("import") && !["", "false", "0", "no"].includes(stop)) {
  console.log("::warning::Đang dừng bài máy soạn (DUNG_BAI_MAY): không đăng bài nào. Muốn đăng lại thì xoá biến đó.");
  process.exit(0);
}
const url = process.env.SUPABASE_URL, key = command?.startsWith("import") ? process.env.SUPABASE_SERVICE_ROLE_KEY : (process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY);
const site = (process.env.SITE_URL ?? "https://lucas-sport.radarss.workers.dev").replace(/\/$/, "");
if (!url || !key) throw new Error("Thiếu SUPABASE_URL hoặc khoá Supabase");
const db: SupabaseClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const LANGS = ["vi", "en"] as const;
/** Xếp hàng viết trước chừng này ngày. Con số Radar AI chỉ có sau khi dự đoán khoá (khoảng 96 giờ trước trận). */
const AHEAD_DAYS = 7;
/** Thư mục chờ là dữ liệu từ ngoài: giới hạn số tệp và cỡ tệp mỗi lượt. */
const MAX_FILES = 200, MAX_BYTES = 100_000;

async function read<T>(what: string, query: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error || data === null) throw new Error(`không đọc được ${what}: ${error?.message ?? "rỗng"}`);
  return data;
}

const STATUS: Record<string, string> = { draft: "bản nháp", submitted: "chờ duyệt", changes_requested: "cần sửa", approved: "đã duyệt", published: "đã đăng", withdrawn: "đã gỡ" };

type MatchRow = { id: number; kickoff_at: string; status: string; kickoff_confirmed: boolean; home: { name_en: string; short_name: string | null; slug_en: string }; away: { name_en: string; short_name: string | null; slug_en: string }; season: { competition: { slug_en: string } } };
/** Mỗi lượt soạn tối đa chừng này trận sau trận; dư thì lượt sau viết tiếp trong hạn bốn ngày. */
const RECAP_QUEUE = 10;
const MATCH = "id,kickoff_at,status,kickoff_confirmed,home:teams!matches_home_team_id_fkey(name_en,short_name,slug_en),away:teams!matches_away_team_id_fkey(name_en,short_name,slug_en),season:seasons!inner(competition:competitions!inner(slug_en))";

/** Số của trang cho một trận, đúng thứ mà biểu mẫu soạn bài nhận. */
async function siteViews(matchId: number, lang: string, after: boolean): Promise<{ views: SiteView[]; facts: Fact[]; locked: boolean; note?: string }> {
  const res = await fetch(`${site}/goi-y-du-kien?match=${matchId}&lang=${lang}${after ? "&after=1" : ""}`);
  if (!res.ok) throw new Error(`trang trả ${res.status} cho gợi ý dữ kiện của trận ${matchId}`);
  const body = (await res.json()) as { facts: Fact[]; numbers?: SiteNumbers[]; note?: string };
  const numbers = body.numbers ?? [];
  return { facts: body.facts, views: numbers.map((n) => ({ facts: body.facts, numbers: n })), locked: numbers.some((n) => n.forecast !== null), note: body.note };
}

const filesIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => join(dir, f)).filter((f) => statSync(f).isFile() && statSync(f).size <= MAX_BYTES).slice(0, MAX_FILES) : []);
function load(file: string): { article: Incoming } | { error: string } {
  try { return parseIncoming(JSON.parse(readFileSync(file, "utf8"))); } catch (e) { return { error: `không đọc được JSON (${e instanceof Error ? e.message : String(e)})` }; }
}

const NAMES = { preview: "bài nhận định", recap: "bài sau trận" } as const;
const keyOf = (a: { kind?: string; match_id: number; lang: string }) => `${a.kind ?? "preview"}:${a.match_id}:${a.lang}`;
/** Bài nhận định và bài sau trận đã có của các trận này, ở mọi trạng thái (nháp, chờ duyệt, đang đăng, đã gỡ): khoá loại, trận và ngôn ngữ → các trạng thái. */
async function articlesOf(ids: number[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (ids.length === 0) return out;
  const rows = await read("bài đã có", db.from("articles").select("kind,match_id,lang,status").in("kind", ["preview", "recap"]).in("match_id", ids).limit(1000).overrideTypes<{ kind: string; match_id: number; lang: string; status: string }[], { merge: false }>());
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
  const s = await siteViews(a.match_id, a.lang, a.kind === "recap");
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
  const have = new Set((await articlesOf(ids)).keys());
  // Bài đã nằm trong thư mục chờ thì coi như đã viết, dù chưa nhập.
  for (const f of args[0] ? filesIn(args[0]) : []) { const p = load(f); if ("article" in p) have.add(keyOf(p.article)); }
  type Odds = { match_id: number; p_home: number; p_draw: number; p_away: number; kickoff_at: string; match: { kickoff_at: string } };
  // Chỉ bản chính thức còn hiệu lực: trận dời ngày thì bản khoá cho ngày cũ không tính.
  const odds = new Map((ids.length ? inForce(await read("dự đoán", db.from("predictions").select("match_id,p_home,p_draw,p_away,kickoff_at,match:matches!inner(kickoff_at)").eq("source", "model").in("match_id", ids).order("locked_at").limit(2000).overrideTypes<Odds[], { merge: false }>())) : []).map((p) => [Number(p.match_id), p]));
  const need = matches.filter((m) => LANGS.some((l) => !have.has(keyOf({ match_id: m.id, lang: l }))));
  // Thứ hạng tính từ mọi trận của mùa, để biết trận nào trang chủ xếp vào "Đáng xem".
  type Cell = { id: number; season_id: number; round: string | null; kickoff_at: string; status: string; home_team_id: number; away_team_id: number; home_score: number | null; away_score: number | null };
  const CELL = "id,season_id,round,kickoff_at,status,home_team_id,away_team_id,home_score,away_score";
  const own = new Map((need.length ? await read("trận cần bài", db.from("matches").select(CELL).in("id", need.map((m) => m.id)).limit(300).overrideTypes<Cell[], { merge: false }>()) : []).map((c) => [c.id, c]));
  const seasons = new Map(await Promise.all([...new Set([...own.values()].map((c) => c.season_id))].map(async (id) => [id, await read("trận của mùa", db.from("matches").select(CELL).eq("season_id", id).neq("status", "cancelled").order("id").limit(1000).overrideTypes<Cell[], { merge: false }>())] as const)));
  const watch = (id: number) => { const c = own.get(id), p = odds.get(id); return c ? watchReason(c, seasons.get(c.season_id)!, p ? [p.p_home, p.p_draw, p.p_away] : null) : null; };
  const queue = rankPreviews(need.map((m) => ({
    match_id: m.id, league: m.season.competition.slug_en, kickoff_at: m.kickoff_at, home: m.home.short_name ?? m.home.name_en, away: m.away.short_name ?? m.away.name_en, radar_ai: odds.has(m.id), important: hasBigTeam(m), watch: watch(m.id),
    missing: LANGS.filter((l) => !have.has(keyOf({ match_id: m.id, lang: l }))), facts: LANGS.map((l) => `${site}/goi-y-du-kien?match=${m.id}&lang=${l}`),
  })));
  console.log(JSON.stringify({ built_at: new Date(now).toISOString(), note: `pick=true: viết ở lượt này, tối đa ${PREVIEW_PICKS} trận, theo thứ tự trong danh sách. watch: lý do trang chủ xếp trận vào mục Đáng xem (top, bottom, even). important: có đội đông người theo dõi. radar_ai=false: dự đoán chưa khoá, bài chưa được có lớp mô hình; nên chờ tới khi khoá rồi mới viết.`, queue }, null, 2));
} else if (command === "queue-recap") {
  // Cùng cách chọn với bàn làm việc của trang quản trị, thêm một điều: trận của đội đông người theo dõi luôn có mặt và đứng trước.
  const now = Date.now();
  type Row = MatchRow & { home_team_id: number; away_team_id: number; home_score: number | null; away_score: number | null; ninety: Score | null };
  const finished = (await read("trận vừa xong", db.from("matches").select(`${MATCH},home_team_id,away_team_id,home_score,away_score,ninety:extra->score_90`).eq("status", "finished").gte("kickoff_at", new Date(now - (RECAP_DAYS - 1) * 86_400_000).toISOString()).in("season.competition.slug_en", LEAGUES.filter((l) => isFeatured(l.key)).map((l) => l.key)).order("kickoff_at").limit(300).overrideTypes<Row[], { merge: false }>())).filter((m) => m.home_score !== null && m.away_score !== null);
  // Kết quả mới chốt tạm theo nguồn nhanh (0076) thì chờ nguồn chính xác nhận rồi mới viết. Chưa có bảng thì không có trận nào như vậy.
  const wait = await db.from("fast_results").select("match_id").is("official_at", null).limit(1000);
  if (wait.error && wait.error.code !== "PGRST205") throw new Error(`Đọc kết quả chốt tạm: ${wait.error.message}`);
  const unsure = new Set((wait.data ?? []).map((r) => Number(r.match_id))), rows = finished.filter((m) => !unsure.has(m.id));
  const ids = rows.map((m) => m.id), have = new Set((await articlesOf(ids)).keys());
  for (const f of args[0] ? filesIn(args[0]) : []) { const p = load(f); if ("article" in p) have.add(keyOf(p.article)); }
  const missing = (id: number) => LANGS.filter((lang) => !have.has(keyOf({ kind: "recap", match_id: id, lang })));
  const items = ids.length ? await read("bài nhận định", db.from("articles").select("id,translation_group,lang,kind,title,status,updated_at,published_at,match_id,slug").eq("kind", "preview").eq("status", "published").in("match_id", ids).limit(1000).overrideTypes<(DeskItem & { slug: string })[], { merge: false }>()) : [];
  const locks = ids.length ? inForce(await read("dự đoán", db.from("predictions").select("match_id,p_home,p_draw,p_away,scoreline,kickoff_at,match:matches!inner(kickoff_at),version:model_versions!inner(status)").eq("source", "model").eq("version.status", "primary").in("match_id", ids).order("locked_at").limit(2000).overrideTypes<(LockedForecast & { match_id: number; kickoff_at: string; match: { kickoff_at: string } })[], { merge: false }>())) : [];
  const done = rows.filter((m) => missing(m.id).length > 0).map((m): DoneMatch => ({ id: m.id, kickoff_at: m.kickoff_at, confirmed: true, status: m.status, home_team_id: m.home_team_id, away_team_id: m.away_team_id, home: m.home.short_name ?? m.home.name_en, away: m.away.short_name ?? m.away.name_en, competition_id: null, score: { home: m.home_score!, away: m.away_score! }, ninety: m.ninety }));
  const important = new Set(rows.filter(hasBigTeam).map((m) => m.id));
  const queue = recapIdeas({ matches: done, items, forecasts: new Map(locks.map((p) => [p.match_id, p])), now, important }, RECAP_QUEUE).map((x) => ({
    match_id: x.match.id, league: rows.find((m) => m.id === x.match.id)!.season.competition.slug_en, kickoff_at: x.match.kickoff_at, home: x.match.home, away: x.match.away, result: x.reason, important: important.has(x.match.id), why: important.has(x.match.id) ? "đội đông người theo dõi" : x.promised ? "đã đăng nhận định" : "kết quả bất ngờ",
    missing: missing(x.match.id), previews: Object.fromEntries(items.filter((a) => a.match_id === x.match.id).map((a) => [a.lang, articlePath(a.lang, a.slug)])), facts: LANGS.map((l) => `${site}/goi-y-du-kien?match=${x.match.id}&lang=${l}&after=1`),
  }));
  console.log(JSON.stringify({ built_at: new Date(now).toISOString(), queue }, null, 2));
} else if (command === "check" || command === "import") {
  let files = command === "import" ? filesIn(args[0] ?? "") : args;
  if (files.length === 0) { console.log(command === "import" ? "Không có bài chờ nào." : "Chưa chỉ tệp nào để kiểm."); process.exit(0); }
  if (command === "import") {
    // Trận đã có bài thì bỏ qua trước cổng: tệp cũ nằm lại trên nhánh chờ đương nhiên trùng với chính bài đã đăng.
    // Tính cả bài đã gỡ, để bài người ta rút xuống không tự lên lại; muốn sửa hay đăng lại thì làm ở trang quản trị.
    const loaded = files.map((file) => ({ file, p: load(file) }));
    const have = await articlesOf([...new Set(loaded.flatMap(({ p }) => ("article" in p ? [p.article.match_id] : [])))]);
    files = loaded.flatMap(({ file, p }) => {
      const states = "article" in p ? have.get(keyOf(p.article)) : undefined;
      if (!states || !("article" in p)) return [file];
      console.log(`${file}: trận ${p.article.match_id} đã có ${NAMES[p.article.kind ?? "preview"]} ${p.article.lang} (${states.map((s) => STATUS[s] ?? s).join(", ")}), bỏ qua`);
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
      const { data, error } = await db.rpc(r.article!.kind === "recap" ? "article_machine_recap_submit" : "article_machine_submit", { p: machinePayload(r.draft!, r.report!) });
      // Cơ sở dữ liệu chưa có hàm (0050, 0065): nói rõ một lần rồi thôi, không báo đỏ.
      if (error?.code === "PGRST202") { console.log(`::warning::Chưa chạy migration ${r.article!.kind === "recap" ? "0065 nên chưa đăng được bài sau trận" : "0050 nên chưa nhập được bài máy soạn"}.`); break; }
      if (error) { bad++; console.log(`::warning::${file}: cơ sở dữ liệu từ chối: ${error.message}`); continue; }
      console.log(data === null ? `${file}: trận đã có ${NAMES[r.article!.kind ?? "preview"]} ${r.article!.lang}, bỏ qua` : `${file}: đã đăng, bài số ${data}`);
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
  throw new Error("Dùng: articles queue [thư-mục] | queue-recap [thư-mục] | check <tệp…> | import <thư-mục> | check-finance <tệp…> | import-finance <thư-mục>");
}
