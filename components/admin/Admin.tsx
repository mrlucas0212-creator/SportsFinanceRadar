"use client";

import { inForce } from "@/lib/lock-in-force";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { topicIn, type KbAction, type KbHit } from "@/lib/kb-view";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Desk } from "@/components/admin/Desk";
import { History } from "@/components/admin/History";
import { LiveEdit } from "@/components/admin/LiveEdit";
import type { previewArticle as Preview } from "@/components/admin/preview-action";
import { dropAllBackups } from "@/lib/admin/backup";
import type { AuditFile } from "@/lib/article-audit";
import { currentAudits, intentClash, deskTasks, isLive, isScheduled, seedPreview, storyIdeas, type DeskItem, type DeskMatch, type Idea, type Shares, recapIdeas, seedRecap, type DoneMatch, type RecapIdea } from "@/lib/admin/desk";
import { fromVnInput, toVnInput, vnMoment } from "@/lib/admin/time";
import type { Fact, LockedForecast, Score } from "@/lib/fact-suggest";
import { SITE_URL } from "@/lib/site";
import type { Stake } from "@/lib/stakes-view";
import { uploadPhoto } from "@/lib/admin/photo";
import { photosOf } from "@/lib/rich";
import type { LinkTarget } from "@/lib/admin/weave";
import type { Locale } from "@/lib/i18n";
import { KbQueue } from "@/components/admin/KbQueue";
import { Editor, type Option } from "@/components/admin/Editor";
import Link from "@/components/Link";
import { articlePath } from "@/lib/article-view";
import { FAIR, pointsOf, scoreFor, type Points } from "@/lib/admin/score";
import { canPublishNow, checkDraft, emptyDraft, fromRow, fullText, matchWindow, nextSteps, PATH, pathIndex, STATUSES, toPayload, twinDraft, type Draft, type EditKind, type MatchOption, type Report, type Role, type Row, type Status, errorText, visibility } from "@/lib/admin/article";

/** Giờ lúc khoá và giờ đá hiện tại: bỏ bản khoá cho ngày cũ của trận đã dời. */
type Dated = { kickoff_at: string; match: { kickoff_at: string } };

type Item = DeskItem & { slug: string; review_note: string; check_report: Report | null };
type Open = {
  draft: Draft; matches: MatchOption[]; status: Status; mine: boolean; published: string[]; published_at: string | null;
  /** Bản đã lưu còn lỗi chặn: chưa cho đi tiếp trong quy trình. */ blocked: boolean;
  /** Lần lưu cuối đã thấy; gửi kèm khi lưu để không đè lên bản người khác vừa lưu. null: bài chưa có lần lưu nào. */ revision: number | null;
  /** Bản đang trên web, khi đang soạn bản sửa cho nó. */ live: Draft | null;
  /** Đổi số này để biểu mẫu nạp lại từ `draft`. */ nonce: number;
};
type Extra = { edits: Map<number, { saved_by: string }>; /** Cơ sở dữ liệu đã có migration 0046. */ canEditLive: boolean; matches: DeskMatch[]; kickoffs: Map<number, string>; stakes: Map<number, Stake[]>; shares: Map<number, Shares>; done: DoneMatch[]; forecasts: Map<number, LockedForecast>; people: Map<string, string>; /** Bài lưu từ trước khi có phần chấm điểm: chấm ngay lúc mở trang. */ points: Map<number, Points>; /** null: chưa đọc được lượt kiểm. */ audit: AuditFile | null; at: number };
type Stage = { at: "loading" } | { at: "signin" } | { at: "enroll"; factorId: string; qr: string; secret: string } | { at: "challenge"; factorId: string } | { at: "nostaff"; userId: string } | { at: "ready"; userId: string; role: Role; strong: boolean };

type MatchRow = { id: number; kickoff_at: string; kickoff_confirmed: boolean; status: string; home_team_id: number; away_team_id: number; season: { competition_id: number } | null };
const MATCH_COLUMNS = "id,kickoff_at,kickoff_confirmed,status,home_team_id,away_team_id,season:seasons(competition_id)";
let opened = 0;
const nextNonce = () => (opened += 1);
/** Các bước đưa bài tới gần người đọc: bị khoá khi bản đã lưu còn lỗi chặn. Trả lại, gỡ, đưa về nháp thì không. */
const FORWARD = new Set<Status>(["submitted", "approved", "published"]);
const field = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const primary = "min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-50";
const plain = "min-h-11 rounded-lg border border-neutral-300 px-4 font-semibold hover:bg-neutral-50";

/** Trang quản trị bài viết. Trình duyệt nói chuyện thẳng với Supabase bằng khoá công khai và phiên đăng nhập; quyền do cơ sở dữ liệu ép, giao diện chỉ ẩn nút cho gọn. */
const ROLES = { owner: "Chủ dự án", editor: "Biên tập viên", writer: "Người viết", data: "Người phụ trách số liệu" } as const;

type Props = { url: string; anonKey: string; names: string[]; targets: Record<Locale, LinkTarget[]>; charts: { slug: string; vi: string; en: string }[]; previewArticle: typeof Preview };
export function Admin({ url, anonKey, names, targets, charts, previewArticle }: Props) {
  const db: SupabaseClient = useMemo(() => createClient(url, anonKey, { auth: { storageKey: "lucas-admin" } }), [url, anonKey]);
  const [stage, setStage] = useState<Stage>({ at: "loading" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [authors, setAuthors] = useState<{ id: number; name: string }[]>([]);
  const [leagues, setLeagues] = useState<Option[]>([]);
  const [teams, setTeams] = useState<Option[]>([]);
  const [only, setOnly] = useState<Status | null>(null);
  const [kbOpen, setKbOpen] = useState(false);
  const [open, setOpen] = useState<Open | null>(null);
  const [extra, setExtra] = useState<Extra | null>(null);
  const [dirty, setDirty] = useState(false);
  const [at, setAt] = useState("");
  const [find, setFind] = useState("");
  const [restored, setRestored] = useState<{ nonce: number; draft: Draft } | null>(null);

  const say = (e: { message: string } | null) => { setError(e ? errorText(e.message) : ""); return !e; };

  // Bài khác đang trên web cũng là chỗ dẫn tới được; tìm theo tiêu đề trong bảng Liên kết.
  const lang = open?.draft.lang ?? "vi", openId = open?.draft.id ?? null;
  const tools = useMemo(() => ({
    targets: [...targets[lang], ...items.filter((x) => x.status === "published" && x.lang === lang && x.id !== openId).map((x): LinkTarget => ({ phrases: [x.title], href: articlePath(lang, x.slug), what: lang === "vi" ? "bài viết" : "article" }))],
    indicators: charts.map((c) => ({ slug: c.slug, name: c[lang] })), imageBase: url, upload: (file: File) => uploadPhoto(db.storage, file),
    library: async () => { const { data, error: e } = await db.from("articles").select("body").order("updated_at", { ascending: false }).limit(200); if (e) throw new Error(e.message); return photosOf((data ?? []).map((x) => x.body)); },
  }), [targets, charts, items, lang, openId, url, db]);

  const load = useCallback(async () => {
    const [list, who, comps, clubs] = await Promise.all([
      db.from("articles").select("id,translation_group,lang,kind,slug,title,status,updated_at,published_at,created_by,match_id,review_note,check_report").order("updated_at", { ascending: false }).limit(500),
      db.from("authors").select("id,name").order("id"),
      db.from("competitions").select("id,name_vi").order("id"),
      db.from("teams").select("id,name_en").order("name_en").limit(1000),
    ]);
    if (list.error) return setError(errorText(list.error.message));
    setItems(list.data as Item[]);
    setAuthors(who.data ?? []);
    setLeagues((comps.data ?? []).map((c) => ({ id: Number(c.id), name: String(c.name_vi) })));
    setTeams((clubs.data ?? []).map((t) => ({ id: Number(t.id), name: String(t.name_en) })));
    // Phần dưới chỉ phục vụ bàn làm việc: lỗi ở đây không được chặn việc soạn bài.
    const now = Date.now(), listed = list.data as Item[];
    const linked = [...new Set(listed.flatMap((x) => (x.match_id === null ? [] : [x.match_id])))];
    const [edits, soon, kicks, staff, past, unscored, audit] = await Promise.all([
      db.from("article_edits").select("article_id,saved_by"),
      db.from("matches").select(MATCH_COLUMNS).eq("status", "scheduled").gte("kickoff_at", new Date(now).toISOString()).lte("kickoff_at", new Date(now + 3 * 86_400_000).toISOString()).order("kickoff_at").limit(150),
      linked.length === 0 ? null : db.from("matches").select("id,kickoff_at,home_team_id,away_team_id").in("id", linked),
      db.from("staff").select("user_id,display_name"),
      db.from("matches").select(`${MATCH_COLUMNS},home_score,away_score,ninety:extra->score_90`).eq("status", "finished").gte("kickoff_at", new Date(now - 3 * 86_400_000).toISOString()).order("kickoff_at", { ascending: false }).limit(200),
      db.from("articles").select("*").is("check_report->score", null).order("updated_at", { ascending: false }).limit(60),
      fetch("/kiem-bai.json", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<AuditFile>) : null)).catch(() => null),
    ]);
    const name = new Map((clubs.data ?? []).map((t) => [Number(t.id), String(t.name_en)]));
    const toMatch = (m: MatchRow): DeskMatch => ({
      id: m.id, kickoff_at: m.kickoff_at, confirmed: m.kickoff_confirmed, status: m.status, home_team_id: m.home_team_id, away_team_id: m.away_team_id, home: name.get(m.home_team_id) ?? "?", away: name.get(m.away_team_id) ?? "?", competition_id: m.season?.competition_id ?? null,
    });
    const matches = ((soon.data ?? []) as unknown as MatchRow[]).map(toMatch);
    const done = ((past.data ?? []) as unknown as (MatchRow & { home_score: number; away_score: number; ninety: Score | null })[]).map((m): DoneMatch => ({ ...toMatch(m), score: { home: m.home_score, away: m.away_score }, ninety: m.ninety }));
    const pairs = new Map((kicks?.data ?? []).map((m) => [Number(m.id), [name.get(Number(m.home_team_id)) ?? "?", name.get(Number(m.away_team_id)) ?? "?"] as const]));
    const points = new Map((unscored.data ?? []).map((row) => {
      const draft = fromRow(row as Row);
      return [draft.id!, pointsOf(scoreFor(draft, checkDraft(draft, names, []), { pair: draft.match_id === null ? null : (pairs.get(draft.match_id) ?? null), author: (who.data ?? []).find((a) => Number(a.id) === draft.author_id)?.name ?? null, clash: intentClash(draft, listed)?.other.title ?? null }))] as const;
    }));
    const ids = matches.map((m) => m.id);
    const [shares, stakes, locked] = await Promise.all([
      ids.length === 0 ? null : db.from("predictions").select("match_id,p_home,p_draw,p_away,kickoff_at,match:matches!inner(kickoff_at)").eq("source", "model").in("match_id", ids).order("locked_at"),
      ids.length === 0 ? null : db.from("match_stakes").select("simulation_run_id,match_id,team_id,kind,p_if_home,p_if_draw,p_if_away,n_home,n_draw,n_away").in("match_id", ids).order("simulation_run_id", { ascending: false }).limit(1000),
      // Khoá sau cùng đứng cuối, nên ghi đè vào bảng tra: cùng cách chọn với trang trận.
      done.length === 0 ? null : db.from("predictions").select("match_id,p_home,p_draw,p_away,scoreline,kickoff_at,match:matches!inner(kickoff_at)").eq("source", "model").in("match_id", done.map((m) => m.id)).order("locked_at"),
    ]);
    // Mỗi trận chỉ lấy lần mô phỏng mới nhất.
    const newest = new Map<number, number>(), byMatch = new Map<number, Stake[]>();
    for (const s of (stakes?.data ?? []) as (Stake & { simulation_run_id: number })[]) {
      if (!newest.has(s.match_id)) newest.set(s.match_id, s.simulation_run_id);
      if (newest.get(s.match_id) === s.simulation_run_id) byMatch.set(s.match_id, [...(byMatch.get(s.match_id) ?? []), s]);
    }
    setExtra({
      edits: new Map((edits.data ?? []).map((e) => [Number(e.article_id), { saved_by: String(e.saved_by) }])), canEditLive: !edits.error, matches, done, points, audit, at: now, stakes: byMatch,
      kickoffs: new Map((kicks?.data ?? []).map((m) => [Number(m.id), String(m.kickoff_at)])), people: new Map((staff.data ?? []).map((s) => [String(s.user_id), String(s.display_name)])),
      shares: new Map(inForce((shares?.data ?? []) as unknown as (Shares & Dated & { match_id: number })[]).map((p) => [p.match_id, p])),
      forecasts: new Map(inForce((locked?.data ?? []) as unknown as (LockedForecast & Dated & { match_id: number })[]).map((p) => [p.match_id, { ...p, scoreline: p.scoreline ?? [] }])),
    });
  }, [db, names]);

  const resolve = useCallback(async () => {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return setStage({ at: "signin" });
    const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level && level.nextLevel === "aal2" && level.currentLevel !== "aal2") {
      const { data: factors } = await db.auth.mfa.listFactors();
      const totp = factors?.totp[0];
      if (totp) return setStage({ at: "challenge", factorId: totp.id });
    }
    const { data: role } = await db.rpc("staff_role");
    if (!role) return setStage({ at: "nostaff", userId: session.user.id });
    setStage({ at: "ready", userId: session.user.id, role: role as Role, strong: level?.currentLevel === "aal2" });
    await load();
  }, [db, load]);

  // Nghe trạng thái đăng nhập của Supabase: lần đầu mở trang nó báo phiên đã lưu (nếu có). Gọi lại ở lượt sau để không khoá bộ xác thực.
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") setTimeout(() => void resolve(), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [db, resolve]);

  async function signIn(form: FormData) {
    setBusy(true);
    const { error: e } = await db.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
    setBusy(false);
    if (say(e)) await resolve();
  }
  async function enroll() {
    setBusy(true);
    const { data, error: e } = await db.auth.mfa.enroll({ factorType: "totp" });
    setBusy(false);
    if (say(e) && data) setStage({ at: "enroll", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function verify(factorId: string, form: FormData) {
    setBusy(true);
    const { error: e } = await db.auth.mfa.challengeAndVerify({ factorId, code: String(form.get("code")).replace(/\s/g, "") });
    setBusy(false);
    if (say(e)) await resolve();
  }
  async function signOut() {
    if (dirty && !window.confirm("Còn phần chưa lưu và sẽ mất khi đăng xuất. Vẫn đăng xuất?")) return;
    await db.auth.signOut();
    dropAllBackups();
    setItems([]);
    setOpen(null);
    setStage({ at: "signin" });
  }
  /** Các trận của một đội trong 30 ngày trước và sau hôm nay: đủ cho bài nhận định và bài tường thuật. */
  /** Chạy bằng phiên đăng nhập của người viết, nên thấy cả mục nháp; người ngoài gọi cùng hàm chỉ thấy mục công khai. */
  async function searchKb(query: string, lang: string): Promise<KbHit[]> {
    const { data, error: e } = await db.rpc("search_kb", { p_query: query, p_lang: lang, p_limit: 8 });
    if (e) throw new Error(e.message);
    return (data ?? []) as KbHit[];
  }

  // Giữ nguyên một hàm giữa các lần vẽ: biểu mẫu gọi nó trong một hiệu ứng.
  const suggestKb = useCallback(async (topics: string[], lang: string): Promise<KbHit[]> => {
    const { data, error: e } = await db.rpc("suggest_kb", { p_tags: topics.map((t) => topicIn(t, lang)), p_lang: lang, p_limit: 5 });
    if (e) throw new Error(e.message);
    return (data ?? []) as KbHit[];
  }, [db]);
  async function reviewKb(id: number, action: KbAction): Promise<void> {
    const { error: e } = await db.rpc("kb_review", { p_id: id, p_action: action });
    if (e) throw new Error(e.message);
  }

  async function loadMatches(teamId: number): Promise<MatchOption[]> {
    const window = matchWindow();
    const { data, error: e } = await db.from("matches").select("id,kickoff_at,home_team_id,away_team_id").or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
      .gte("kickoff_at", window.from).lte("kickoff_at", window.to).order("kickoff_at").limit(40);
    if (!say(e) || !data) return [];
    const name = (id: number) => teams.find((t) => t.id === id)?.name ?? "?";
    return data.map((m) => ({ id: Number(m.id), kickoff_at: String(m.kickoff_at), home: name(Number(m.home_team_id)), away: name(Number(m.away_team_id)) }));
  }
  /** Mở một bài có sẵn, một bài mới, hoặc (có `seed`) bản ngôn ngữ kia của một bài. */
  async function edit(item: Item | null, seed?: Draft) {
    if (stage.at !== "ready") return;
    setError("");
    setAt("");
    setDirty(false);
    const lang = item?.lang ?? seed?.lang ?? "vi";
    const others = await db.from("articles").select("id,title,body").eq("status", "published").eq("lang", lang).limit(200);
    const published = (others.data ?? []).filter((o) => o.id !== item?.id).map((o) => fullText(o.title, o.body));
    if (!item) {
      const draft = seed ?? emptyDraft();
      return setOpen({ draft, matches: draft.team_id === null ? [] : await loadMatches(draft.team_id), status: "draft", mine: true, published, published_at: null, blocked: true, revision: null, live: null, nonce: nextNonce() });
    }
    // Hỏi mã lần lưu trước nội dung: nếu có ai lưu xen giữa thì lần lưu sau bị từ chối, chứ không đè im lặng.
    const revision = await lastRevision(item.id);
    const { data, error: e } = await db.from("articles").select("*").eq("id", item.id).single();
    if (!say(e) || !data) return;
    const draft = fromRow(data);
    let matches = draft.team_id === null ? [] : await loadMatches(draft.team_id);
    // Trận đã gắn có thể đã ra ngoài khoảng 30 ngày: nạp riêng để ô chọn vẫn hiện đúng.
    if (draft.match_id !== null && !matches.some((m) => m.id === draft.match_id)) {
      const one = await db.from("matches").select("id,kickoff_at,home_team_id,away_team_id").eq("id", draft.match_id).maybeSingle();
      const name = (id: number) => teams.find((t) => t.id === id)?.name ?? "?";
      if (one.data) matches = [{ id: Number(one.data.id), kickoff_at: String(one.data.kickoff_at), home: name(Number(one.data.home_team_id)), away: name(Number(one.data.away_team_id)) }, ...matches];
    }
    setOpen({ draft, matches, status: data.status, mine: data.created_by === stage.userId, published, published_at: data.published_at, blocked: ((data.check_report as Report | null)?.errors.length ?? 1) > 0, revision, live: null, nonce: nextNonce() });
  }
  async function lastRevision(id: number, by?: string): Promise<number | null> {
    let query = db.from("article_revisions").select("id").eq("article_id", id).order("id", { ascending: false }).limit(1);
    if (by) query = query.eq("saved_by", by);
    const { data } = await query;
    return data?.[0] ? Number(data[0].id) : null;
  }
  /** Soạn bản sửa cho bài đang đăng: mở bản sửa đang chờ nếu có, không thì bắt đầu từ bản trên web. */
  async function editLive() {
    if (!open || open.draft.id === null) return;
    const id = open.draft.id;
    setBusy(true);
    const revision = await lastRevision(id);
    const { data, error: e } = await db.from("article_edits").select("payload").eq("article_id", id).maybeSingle();
    setBusy(false);
    if (!say(e)) return;
    const payload = data?.payload as (Row & { check_report?: Report }) | undefined;
    setOpen((o) => (o ? { ...o, live: o.draft, draft: payload ? { ...fromRow(payload), id, translation_group: o.draft.translation_group, lang: o.draft.lang } : o.draft, blocked: (payload?.check_report?.errors.length ?? 0) > 0, revision, nonce: nextNonce() } : o));
  }
  async function applyEdit(kind: EditKind, note: string) {
    const id = open?.draft.id;
    if (!id) return;
    setBusy(true);
    const { error: e } = await db.rpc("article_edit_apply", { p_id: id, p_kind: kind, p_note: note });
    setBusy(false);
    if (say(e)) await reopen(id);
  }
  async function discardEdit() {
    const id = open?.draft.id;
    if (!id) return;
    const { error: e } = await db.rpc("article_edit_discard", { p_id: id });
    if (say(e)) await reopen(id);
  }
  async function preview(draft: Draft) {
    const { data: { session } } = await db.auth.getSession();
    return previewArticle(session?.access_token ?? "", draft);
  }
  async function reopen(id: number) {
    await load();
    const item = items.find((x) => x.id === id);
    if (item) await edit(item);
  }
  /** Bài dựng sẵn khung từ một trận trong bàn làm việc: máy điền dữ kiện, người viết phần nhận định. */
  async function write(query: string, seed: (facts: Fact[]) => Draft) {
    setBusy(true);
    const res = await fetch(`/goi-y-du-kien?${query}&lang=vi`).then((r) => r.json() as Promise<{ facts?: Fact[] }>).catch(() => ({ facts: [] as Fact[] }));
    setBusy(false);
    await edit(null, seed(res.facts ?? []));
    if (!res.facts?.length) setError("Chưa lấy được bảng dữ kiện của trận. Bấm Gợi ý dữ kiện từ số liệu để thử lại.");
  }
  const writePreview = (idea: Idea) => write(`match=${idea.match.id}`, (facts) => seedPreview(idea.match, facts, authors[0]?.id ?? null, SITE_URL));
  const writeRecap = (idea: RecapIdea) => write(`match=${idea.match.id}&after=1`, (facts) => seedRecap(idea, facts, authors[0]?.id ?? null, SITE_URL));
  async function save(draft: Draft, report: Report): Promise<boolean> {
    if (stage.at !== "ready" || !open) return false;
    setBusy(true);
    const { data, error: e } = await db.rpc(open.live ? "article_edit_save" : "article_save", { p_id: draft.id, p: toPayload(draft, report, draft.id === null ? undefined : open.revision) });
    const revision = e ? null : await lastRevision(data as number, stage.userId);
    setBusy(false);
    if (!say(e)) return false;
    setOpen((o) => (o ? { ...o, draft: { ...draft, id: data as number }, blocked: report.errors.length > 0, revision } : o));
    await load();
    return true;
  }
  /** Chuyển một hay nhiều bước liền nhau. Giữ bài mở và hiện trạng thái mới: đóng về danh sách ngay thì dễ tưởng "Duyệt" là đã đăng. */
  async function move(id: number, steps: Status[], publishAt: string | null = null) {
    const last = steps.at(-1)!;
    const note = last === "changes_requested" || last === "withdrawn" ? window.prompt("Ghi chú cho người viết:") : "";
    if (note === null) return; // bấm Huỷ ở ô ghi chú
    setBusy(true);
    for (const to of steps) {
      const { error: e } = await db.rpc("article_transition", { p_id: id, p_to: to, p_note: note, ...(to === "published" && publishAt && { p_at: publishAt }) });
      if (!say(e)) break;
      setOpen((o) => (o ? { ...o, status: to, published_at: to === "published" ? (o.published_at ?? publishAt ?? new Date().toISOString()) : to === "approved" && o.status === "published" ? null : o.published_at } : o));
    }
    setBusy(false);
    await load();
  }

  const alert = error && <p role="alert" className="mt-3 rounded-lg border border-red-700 px-3 py-2 text-sm text-red-700">{error}</p>;
  const code = (factorId: string) => (
    <form className="mt-4 max-w-xs space-y-3" action={(f) => verify(factorId, f)}>
      <label className="block text-sm font-semibold">Mã 6 số trong ứng dụng xác thực
        <input name="code" inputMode="numeric" autoComplete="one-time-code" required className={field} />
      </label>
      <button className={primary} disabled={busy}>Xác nhận</button>
    </form>
  );

  if (stage.at === "loading") return <p>Đang mở…</p>;
  if (stage.at === "signin") return (
    <div className="max-w-sm">
      <h1 className="font-display text-2xl font-semibold">Quản trị Sports Finance Radar</h1>
      <p className="mt-2 text-sm text-neutral-600">Chỉ dành cho ban biên tập. Tài khoản do chủ dự án cấp.</p>
      <form className="mt-4 space-y-3" action={signIn}>
        <label className="block text-sm font-semibold">Email<input name="email" type="email" autoComplete="username" required className={field} /></label>
        <label className="block text-sm font-semibold">Mật khẩu<input name="password" type="password" autoComplete="current-password" required className={field} /></label>
        <button className={primary} disabled={busy}>{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
      </form>
      {alert}
    </div>
  );
  if (stage.at === "challenge") return <div><h1 className="font-display text-2xl font-semibold">Xác thực hai bước</h1>{code(stage.factorId)}{alert}<button className={`${plain} mt-4`} onClick={signOut}>Đăng xuất</button></div>;
  if (stage.at === "enroll") return (
    <div>
      <h1 className="font-display text-2xl font-semibold">Bật xác thực hai bước</h1>
      <p className="mt-2 max-w-prose text-sm">Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, 1Password…), quét mã dưới đây rồi nhập mã 6 số. Không chụp và không gửi mã này cho ai.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh mã QR là dữ liệu nhúng do Supabase trả về, không phải tệp trên mạng. */}
      <img src={stage.qr} alt="Mã QR để thêm vào ứng dụng xác thực" width={200} height={200} className="mt-3 rounded-lg bg-white p-2" />
      <p className="mt-2 text-sm">Không quét được thì nhập tay: <code className="break-all">{stage.secret}</code></p>
      {code(stage.factorId)}
      {alert}
    </div>
  );
  if (stage.at === "nostaff") return (
    <div className="max-w-prose">
      <h1 className="font-display text-2xl font-semibold">Tài khoản chưa có vai trò</h1>
      <p className="mt-2">Bạn đã đăng nhập, nhưng tài khoản chưa được gán vai trò trong ban biên tập. Gửi mã dưới đây cho chủ dự án:</p>
      <p className="mt-2"><code className="break-all rounded bg-neutral-100 px-2 py-1">{stage.userId}</code></p>
      <button className={`${plain} mt-4`} onClick={signOut}>Đăng xuất</button>
    </div>
  );

  const lead = stage.role === "owner" || stage.role === "editor";
  const clock = extra?.at ?? 0;
  const pointsFor = (x: Item) => x.check_report?.score ?? extra?.points.get(x.id) ?? null;
  const audits = currentAudits(extra?.audit?.articles ?? [], items);
  const checked = extra?.audit ? { at: extra.audit.built_at, articles: audits.size, matched: [...audits.values()].reduce((n, a) => n + a.matched, 0), manual: [...audits.values()].reduce((n, a) => n + a.manual, 0) } : null;
  const tasks = extra ? deskTasks({ audits, items, edits: new Set(extra.edits.keys()), kickoffs: extra.kickoffs, now: clock, me: stage.userId, role: stage.role, points: new Map(items.flatMap((x) => { const p = pointsFor(x); return p ? [[x.id, p.total] as const] : []; })) }) : [];
  const ideas = extra ? storyIdeas({ matches: extra.matches, items, stakes: extra.stakes, shares: extra.shares, now: clock }) : [];
  const recaps = extra ? recapIdeas({ matches: extra.done, items, forecasts: extra.forecasts, now: clock }) : [];
  const scheduled = open !== null && isScheduled({ status: open.status, published_at: open.published_at }, clock);
  const kickedOff = open?.draft.match_id != null && open.matches.some((m) => m.id === (open.live ?? open.draft).match_id && Date.parse(m.kickoff_at) <= clock);
  const canPublish = open !== null && open.draft.id !== null && open.live === null && (open.status === "approved" ? lead : canPublishNow(open.status, stage.role, open.mine));
  const locked = open !== null && ((open.live === null && open.status !== "draft" && open.status !== "changes_requested") || (stage.role === "writer" && !open.mine) || stage.role === "data");
  const wanted = find.trim().toLowerCase();
  const list = (
    <>
          <h2 className="font-display text-xl font-semibold">Mọi bài</h2>
          {items.length > 8 && <input type="search" aria-label="Tìm bài theo tiêu đề" placeholder="Tìm theo tiêu đề" className={`${field} mt-3 max-w-md`} value={find} onChange={(e) => setFind(e.target.value)} />}
          {items.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Lọc theo trạng thái">
              {([null, "submitted", "approved", "changes_requested", "draft", "published", "withdrawn"] as const).map((s) => {
                const n = s === null ? items.length : items.filter((x) => x.status === s).length;
                return n === 0 ? null : <li key={s ?? "all"}><button aria-pressed={only === s} onClick={() => setOnly(s)} className="min-h-11 rounded-full border border-neutral-300 px-4 text-sm font-semibold aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white">{s === null ? "Tất cả" : STATUSES[s]} <span className="font-normal opacity-80">{n}</span></button></li>;
              })}
            </ul>
          )}
          {items.length === 0 ? <p className="mt-4 text-neutral-600">Chưa có bài nào.</p> : (
            <ul className="mt-4 divide-y divide-neutral-200 rounded-xl border border-neutral-200">
              {items.filter((x) => (only === null || x.status === only) && (wanted === "" || x.title.toLowerCase().includes(wanted))).map((item) => (
                <li key={item.id}>
                  <button className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 text-left hover:bg-neutral-50 sm:grid sm:grid-cols-[6.5rem_1.5rem_minmax(0,1fr)_auto_13rem_3rem]" onClick={() => edit(item)}>
                    <span className="justify-self-start rounded-full border border-neutral-300 px-2 py-0.5 text-xs font-semibold">{isScheduled(item, clock) ? "Hẹn giờ" : STATUSES[item.status]}</span>
                    <span className="text-xs font-semibold uppercase text-neutral-600">{item.lang}</span>
                    <span className="order-last basis-full font-semibold sm:order-none">{item.title}</span>
                    <span className="text-xs text-red-700 empty:max-sm:hidden">{item.check_report && item.check_report.errors.length > 0 ? `${item.check_report.errors.length} lỗi chặn` : ""}</span>
                    {(() => { const p = pointsFor(item); return <span className="text-xs tabular-nums text-neutral-600 empty:max-sm:hidden">{p && <>Điểm <strong className={p.total < FAIR ? "text-red-700" : "text-neutral-900"}>{p.total}</strong> · SEO {p.seo} · AEO/GEO {p.aeo}</>}</span>; })()}
                    <span className="text-xs text-neutral-600">{item.updated_at.slice(8, 10)}/{item.updated_at.slice(5, 7)}</span>
                  </button>
                  {item.review_note && item.status === "changes_requested" && <p className="px-3 pb-3 text-sm text-neutral-600">Ghi chú của người duyệt: {item.review_note}</p>}
                </li>
              ))}
            </ul>
          )}
    </>
  );
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 font-display text-2xl font-semibold [overflow-wrap:anywhere]">{open ? open.draft.title || "Bài mới" : "Quản trị bài viết"}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-neutral-600">{ROLES[stage.role]}{stage.strong ? "" : " · chưa xác thực hai bước"}</span>
          {!stage.strong && <button className={plain} onClick={enroll} disabled={busy}>Bật xác thực hai bước</button>}
          <button className={plain} onClick={signOut}>Đăng xuất</button>
        </div>
      </div>
      {lead && !stage.strong && <p className="mt-3 rounded-lg border border-neutral-300 px-3 py-2 text-sm">Duyệt, đăng và gỡ bài cần xác thực hai bước. Bật một lần, sau đó mỗi lần đăng nhập nhập thêm mã 6 số.</p>}
      {alert}
      {open ? (
        <div className="mt-4">
          {(() => {
            const here = pathIndex(open.status), seen = visibility(open.status, scheduled ? vnMoment(open.published_at!) : null);
            return (
              <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-neutral-200 px-3 py-2">
                <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  {PATH.map((step, i) => (
                    <li key={step.status} aria-current={i === here ? "step" : undefined} className={`flex items-center gap-2 ${i === here ? "font-bold" : i < here ? "text-neutral-700" : "text-neutral-600"}`}>
                      {i > 0 && <span aria-hidden="true" className="text-neutral-600">→</span>}
                      <span className={`rounded-full border px-2.5 py-0.5 ${i === here ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}>{i < here ? "✓ " : ""}{i === 0 && open.status !== "draft" && here === 0 ? STATUSES[open.status] : step.label}</span>
                    </li>
                  ))}
                </ol>
                <p role="status" className="min-w-0 flex-1 basis-72 text-sm"><span aria-hidden="true" className={`mr-1.5 inline-block size-2.5 rounded-full ${seen.live ? "bg-green-700" : "bg-neutral-400"}`} />{seen.text}</p>
                {seen.live && <p className="text-sm"><Link href={articlePath(open.draft.lang, open.draft.slug)} target="_blank" className="font-semibold underline">Xem bài trên web</Link></p>}
              </div>
            );
          })()}
          {open.live ? (
            <LiveEdit live={open.live} saved={open.draft} hasSaved={extra?.edits.has(open.draft.id!) ?? false} kickedOff={kickedOff} dirty={dirty} busy={busy} onApply={applyEdit} onDiscard={discardEdit}
              stop={!lead ? "Bản sửa đã lưu sẽ hiện ở bàn làm việc của người duyệt." : !stage.strong ? "Cần xác thực hai bước để đưa bản sửa lên web." : open.blocked ? "Bản sửa còn lỗi chặn; xem khung Bộ kiểm." : stage.role === "editor" && extra?.edits.get(open.draft.id!)?.saved_by === stage.userId ? "Biên tập viên không tự duyệt bản sửa của mình; nhờ người khác." : null} />
          ) : (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {open.draft.id !== null && extra?.canEditLive && isLive({ status: open.status, published_at: open.published_at }, clock) && stage.role !== "data" && (lead || open.mine) && (
              <button className={primary} disabled={busy} onClick={editLive}>{extra.edits.has(open.draft.id) ? "Mở bản sửa đang chờ" : "Sửa bài đang đăng"}</button>
            )}
            {open.draft.id !== null && canPublishNow(open.status, stage.role, open.mine) && (
              <button className={primary} disabled={busy || dirty || !stage.strong || open.blocked} onClick={() => move(open.draft.id!, ["approved", "published"])}>Duyệt và đăng luôn</button>
            )}
            {open.draft.id !== null && nextSteps(open.status, stage.role, open.mine, scheduled).map((s) => (
              <button key={s.to} className={s.to === "published" ? primary : plain} disabled={busy || (s.strong && !stage.strong) || ((open.blocked || dirty) && FORWARD.has(s.to) && !scheduled)} onClick={() => move(open.draft.id!, [s.to])}>{s.label}</button>
            ))}
            {(() => {
              // Bản ngôn ngữ kia: đã có thì mở, chưa có thì tạo nháp cùng nhóm dịch. Trang bài đã đăng tự nối hai bản bằng hreflang.
              const me = items.find((x) => x.id === open.draft.id);
              if (!me) return null;
              const other = items.find((x) => x.translation_group === me.translation_group && x.lang !== me.lang);
              const name = me.lang === "vi" ? "tiếng Anh" : "tiếng Việt";
              if (other) return <button className={plain} disabled={busy} onClick={() => edit(other)}>Mở bản {name}</button>;
              return stage.role === "data" ? null : <button className={plain} disabled={busy} onClick={() => edit(null, twinDraft({ ...open.draft, translation_group: me.translation_group }))}>Viết bản {name}</button>;
            })()}
          </div>
          )}
          {/* Bài từng đăng giữ ngày đăng gốc nên chỉ đăng lại ngay. */}
          {canPublish && extra?.canEditLive && open.published_at === null && (
            <div className="mb-4 flex flex-wrap items-end gap-2">
              <label className="text-sm font-semibold">Hoặc hẹn giờ đăng (giờ Việt Nam)
                <input type="datetime-local" className={field} min={toVnInput(clock)} value={at} onChange={(e) => setAt(e.target.value)} />
              </label>
              <button className={plain} disabled={busy || dirty || !stage.strong || open.blocked || (fromVnInput(at) ?? "") <= new Date(clock).toISOString()} onClick={() => move(open.draft.id!, open.status === "approved" ? ["published"] : ["approved", "published"], fromVnInput(at))}>{open.status === "approved" ? "Hẹn giờ" : "Duyệt và hẹn giờ"}</button>
            </div>
          )}
          {dirty && !open.live && open.draft.id !== null && nextSteps(open.status, stage.role, open.mine).some((s) => FORWARD.has(s.to)) && <p className="mb-4 text-sm text-red-700">Còn phần chưa lưu; lưu nháp trước khi gửi duyệt.</p>}
          {/* Nói bằng chữ vì sao nút bị khoá: chú thích khi rê chuột không có trên điện thoại. */}
          {open.draft.id !== null && !open.live && !stage.strong && nextSteps(open.status, stage.role, open.mine).some((s) => s.strong) && <p className="mb-4 text-sm text-red-700">Nút duyệt và đăng đang khoá vì phiên này chưa xác thực hai bước.</p>}
          {open.draft.id !== null && !open.live && open.blocked && nextSteps(open.status, stage.role, open.mine).some((s) => FORWARD.has(s.to)) && <p className="mb-4 text-sm text-red-700">Bản đã lưu còn lỗi chặn; sửa theo khung Bộ kiểm rồi lưu lại.</p>}
          {open.draft.id !== null && (
            <details className="mb-4 rounded-xl border border-neutral-200 px-4" key={`ls-${open.draft.id}-${open.revision ?? 0}`}>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Lịch sử lưu và khôi phục</summary>
              <div className="pb-3"><History db={db} articleId={open.draft.id} current={open.draft} people={extra?.people ?? new Map()} canRestore={!locked} onRestore={(draft) => { if (!dirty || window.confirm("Phần chưa lưu trong biểu mẫu sẽ bị thay. Nạp lại bản cũ?")) setRestored({ nonce: open.nonce, draft }); }} /></div>
            </details>
          )}
          <Editor key={`${open.draft.id ?? "new"}-${open.draft.lang}-${open.nonce}`} initial={open.draft} leagues={leagues} teams={teams} initialMatches={open.matches} loadMatches={loadMatches} authors={authors} searchKb={searchKb} suggestKb={suggestKb} reviewKb={stage.role === "owner" || stage.role === "editor" ? reviewKb : undefined} names={names} tools={tools} published={open.published} others={items} busy={busy} saveLabel={open.live ? "Lưu bản sửa" : "Lưu nháp"} onDirty={setDirty} preview={preview} restored={restored?.nonce === open.nonce ? restored.draft : null}
            locked={locked} onSave={save} onClose={() => setOpen(null)} />
        </div>
      ) : kbOpen ? (
        <div className="mt-6">
          <button className={plain} onClick={() => setKbOpen(false)}>← Về danh sách bài</button>
          <KbQueue db={db} lead={lead} />
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex flex-wrap gap-2">
            {stage.role !== "data" && <button className={primary} onClick={() => edit(null)}>Viết bài mới</button>}
            <button className={plain} onClick={() => setKbOpen(true)}>Kho tri thức</button>
          </div>
          {extra && !extra.canEditLive && <p className="mt-4 rounded-lg border border-neutral-300 px-3 py-2 text-sm">Sửa bài đang đăng và hẹn giờ đang tắt vì cơ sở dữ liệu chưa chạy SQL 0046.</p>}
          {!extra ? null : <Desk audit={checked} tasks={tasks} items={items} ideas={ideas} recaps={recaps} busy={busy} canWrite={stage.role !== "data"} onOpen={(id) => void edit(items.find((x) => x.id === id)!)} onWrite={(idea) => void writePreview(idea)} onRecap={(idea) => void writeRecap(idea)} >{list}</Desk>}
          {!extra && list}
        </div>
      )}
    </div>
  );
}
