import "server-only";
import { checkDraft, fromRow, type Row } from "./admin/article";
import { allowedNames } from "./admin/names";
import { matchMoments, matchNumbers, teamMoments, type ArticleAudit, type Audited, type AuditFile, type AuditIssue } from "./article-audit";
import { db, fail } from "./db";
import { getExtras, getForecast, siteAfter, siteBefore, siteTeam } from "./fact-source";
import { factStates, type FactState, type SiteView } from "./fact-suggest";
import { financeEvents, financeStates } from "./finance-facts";
import { getFinanceSite } from "./finance-source";
import { canLive, freshRows, liveFact, liveNeeds, liveRefs } from "./live-facts";
import { getLiveSite } from "./live-source";
import { getChampionsLeague, getLeagues, type League } from "./football";

type Live = Row & Audited & { updated_at: string; published_at: string };
const PAGE = 200;
/** Khách không đọc được cột nội bộ (người soạn, ghi chú duyệt, báo cáo kiểm), nên không dùng `*` (migration 0053). */
const COLUMNS = "id,translation_group,lang,kind,slug,title,summary,body,sources,seo_title,seo_description,noindex,author_id,competition_id,team_id,match_id,status,updated_at,published_at";

/** Bài đang đăng, đọc bằng quyền người đọc ẩn danh: đúng những gì đang ở trên web. */
async function getLive(): Promise<Live[]> {
  const out: Live[] = [];
  for (let from = 0; db; from += PAGE) {
    const { data, error } = await db.from("articles").select(COLUMNS).eq("status", "published").order("id").range(from, from + PAGE - 1).overrideTypes<Live[], { merge: false }>();
    if (error) fail("bài đang đăng", error.message);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

/** Số của trang tại các thời điểm bài được phép nói tới, và điều cần báo về chính trận đó. */
async function viewsOf(a: Live, leagues: readonly League[], now: Date): Promise<{ views: SiteView[]; issues: AuditIssue[] }> {
  if (a.match_id != null) {
    const id = Number(a.match_id), league = leagues.find((l) => l.matches.some((m) => m.id === id));
    const cup = league ? null : await getChampionsLeague();
    const match = (league ?? cup)?.matches.find((m) => m.id === id);
    if (!match) return { views: [], issues: [] };
    const off = a.kind === "preview" && (match.status === "postponed" || match.status === "cancelled");
    const issues: AuditIssue[] = off ? [{ kind: "number", where: "Trận đấu", text: match.status === "postponed" ? "trận đã hoãn, bài vẫn ghi giờ đá cũ." : "trận đã huỷ." }] : [];
    const forecast = await getForecast(id);
    // Trận cúp: chỉ so giờ đá và dự đoán đã khoá.
    if (!league) return { views: [{ facts: [], numbers: matchNumbers(cup!, [], match, forecast, false) }], issues };
    const extras = await getExtras(league, match, forecast);
    const after = a.kind === "preview" ? null : await siteAfter(a.lang, league, match, forecast);
    const views = await Promise.all(matchMoments(league.matches, match, a, now.getTime()).map((m) => siteBefore(a.lang, league, match, m.prior, forecast, extras, m.at)));
    return { views: after ? [after, ...views] : views, issues };
  }
  if (a.team_id != null) {
    const id = Number(a.team_id), league = leagues.find((l) => l.teams.some((t) => t.id === id));
    if (!league) return { views: [], issues: [] };
    return { issues: [], views: await Promise.all(teamMoments(league.matches, a, now.toISOString()).map((m) => siteTeam(a.lang, league, id, m.prior, m.at))) };
  }
  return { views: [], issues: [] };
}

async function audit(a: Live, leagues: readonly League[], names: string[], now: Date, finance: () => ReturnType<typeof getFinanceSite>): Promise<ArticleAudit> {
  const draft = fromRow(a), { views, issues } = await viewsOf(a, leagues, now);
  const refs = canLive(a.kind) ? liveRefs(draft.facts) : [], site = refs.length > 0 ? await getLiveSite(liveNeeds(refs)) : null;
  // Bài có số sống được kiểm với đúng những con số người đọc đang thấy hôm nay.
  if (site) draft.facts = freshRows(draft.facts, a.lang, site);
  const base = a.kind === "finance" ? financeStates(draft.facts, a.lang, await finance()) : factStates(draft.facts, views, a.lang);
  const states = base.map((s, i): FactState => { const tag = site && draft.facts[i]!.live; return !tag ? s : liveFact(tag.ref, a.lang, site) ? { state: "match" } : { state: "off", why: `trang không còn số này, bài đang hiện số cũ của ${tag.as_of}` }; });
  return {
    id: Number(a.id), slug: a.slug, lang: a.lang, updated_at: a.updated_at,
    matched: states.filter((s) => s.state === "match" || s.state === "part").length, manual: states.filter((s) => s.state === "manual").length,
    ...(a.kind === "finance" ? { events: financeEvents(draft.facts, a.lang) } : {}),
    issues: [
      ...issues,
      ...states.flatMap((s, i): AuditIssue[] => (s.state === "drift" ? [{ kind: "number", where: draft.facts[i]!.label, text: `bài ghi “${draft.facts[i]!.value}”, trang là “${s.now}”.` }] : s.state === "off" ? [{ kind: "number", where: draft.facts[i]!.label, text: `bài ghi “${draft.facts[i]!.value}”: ${s.why}.` }] : [])),
      // Máy chủ tự chạy lại bộ kiểm: báo cáo lưu trong bài do trình duyệt tính nên không phải bằng chứng.
      ...checkDraft(draft, names, []).errors.map((e): AuditIssue => ({ kind: "text", where: e.where, text: e.message })),
    ],
  };
}

export async function auditArticles(now: Date): Promise<AuditFile> {
  const [live, leagues] = await Promise.all([getLive(), getLeagues()]);
  const names = allowedNames(leagues), articles: ArticleAudit[] = [];
  // Đọc một lần cho mọi bài tài chính. Đọc hỏng thì từng bài báo lỗi ở khối `catch` bên dưới, các bài khác vẫn được kiểm.
  let site: ReturnType<typeof getFinanceSite> | undefined;
  const finance = () => (site ??= getFinanceSite(live.filter((a) => a.kind === "finance").map((a) => ({ lang: a.lang, facts: fromRow(a).facts })), now));
  for (const a of live) {
    try {
      articles.push(await audit(a, leagues, names, now, finance));
    } catch (e) {
      // Một bài hỏng không được chặn việc dựng và đặt cả trang.
      articles.push({ id: Number(a.id), slug: a.slug, lang: a.lang, updated_at: a.updated_at, matched: 0, manual: 0, issues: [{ kind: "text", where: "Lượt kiểm", text: `máy chưa kiểm được bài này (${e instanceof Error ? e.message : String(e)}).` }] });
    }
  }
  return { built_at: now.toISOString(), articles };
}
