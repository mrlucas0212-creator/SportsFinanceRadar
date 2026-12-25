"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { topicIn, type KbAction, type KbHit } from "@/lib/kb-view";
import { useCallback, useEffect, useMemo, useState } from "react";
import { KbQueue } from "@/components/admin/KbQueue";
import { Editor, type Option } from "@/components/admin/Editor";
import Link from "next/link";
import { articlePath } from "@/lib/article-view";
import { canPublishNow, emptyDraft, fromRow, fullText, matchWindow, nextSteps, PATH, pathIndex, STATUSES, toPayload, twinDraft, type Draft, type MatchOption, type Report, type Role, type Status, errorText, visibility } from "@/lib/admin/article";

type Item = { id: number; translation_group: string; lang: "vi" | "en"; slug: string; title: string; status: Status; updated_at: string; created_by: string; review_note: string; check_report: Report | null };
type Stage = { at: "loading" } | { at: "signin" } | { at: "enroll"; factorId: string; qr: string; secret: string } | { at: "challenge"; factorId: string } | { at: "nostaff"; userId: string } | { at: "ready"; userId: string; role: Role; strong: boolean };

/** Các bước đưa bài tới gần người đọc: bị khoá khi bản đã lưu còn lỗi chặn. Trả lại, gỡ, đưa về nháp thì không. */
const FORWARD = new Set<Status>(["submitted", "approved", "published"]);
const field = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const primary = "min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-50";
const plain = "min-h-11 rounded-lg border border-neutral-300 px-4 font-semibold hover:bg-neutral-50";

/** Trang quản trị bài viết. Trình duyệt nói chuyện thẳng với Supabase bằng khoá công khai và phiên đăng nhập; quyền do cơ sở dữ liệu ép, giao diện chỉ ẩn nút cho gọn. */
export function Admin({ url, anonKey, names }: { url: string; anonKey: string; names: string[] }) {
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
  const [open, setOpen] = useState<{ draft: Draft; matches: MatchOption[]; status: Status; mine: boolean; published: string[]; /** Bản đã lưu còn lỗi chặn: chưa cho đi tiếp trong quy trình. */ blocked: boolean } | null>(null);

  const say = (e: { message: string } | null) => { setError(e ? errorText(e.message) : ""); return !e; };

  const load = useCallback(async () => {
    const [list, who, comps, clubs] = await Promise.all([
      db.from("articles").select("id,translation_group,lang,slug,title,status,updated_at,created_by,review_note,check_report").order("updated_at", { ascending: false }).limit(200),
      db.from("authors").select("id,name").order("id"),
      db.from("competitions").select("id,name_vi").order("id"),
      db.from("teams").select("id,name_en").order("name_en").limit(1000),
    ]);
    if (list.error) return setError(errorText(list.error.message));
    setItems(list.data as Item[]);
    setAuthors(who.data ?? []);
    setLeagues((comps.data ?? []).map((c) => ({ id: Number(c.id), name: String(c.name_vi) })));
    setTeams((clubs.data ?? []).map((t) => ({ id: Number(t.id), name: String(t.name_en) })));
  }, [db]);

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
    await db.auth.signOut();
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
    const lang = item?.lang ?? seed?.lang ?? "vi";
    const others = await db.from("articles").select("id,title,body").eq("status", "published").eq("lang", lang).limit(200);
    const published = (others.data ?? []).filter((o) => o.id !== item?.id).map((o) => fullText(o.title, o.body));
    if (!item) {
      const draft = seed ?? emptyDraft();
      return setOpen({ draft, matches: draft.team_id === null ? [] : await loadMatches(draft.team_id), status: "draft", mine: true, published, blocked: true });
    }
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
    setOpen({ draft, matches, status: data.status, mine: data.created_by === stage.userId, published, blocked: ((data.check_report as Report | null)?.errors.length ?? 1) > 0 });
  }
  async function save(draft: Draft, report: Report) {
    setBusy(true);
    const { data, error: e } = await db.rpc("article_save", { p_id: draft.id, p: toPayload(draft, report) });
    setBusy(false);
    if (!say(e)) return;
    setOpen((o) => (o ? { ...o, draft: { ...draft, id: data as number }, blocked: report.errors.length > 0 } : o));
    await load();
  }
  /** Chuyển một hay nhiều bước liền nhau. Giữ bài mở và hiện trạng thái mới: đóng về danh sách ngay thì dễ tưởng "Duyệt" là đã đăng. */
  async function move(id: number, steps: Status[]) {
    const last = steps.at(-1)!;
    const note = last === "changes_requested" || last === "withdrawn" ? window.prompt("Ghi chú cho người viết:") : "";
    if (note === null) return; // bấm Huỷ ở ô ghi chú
    setBusy(true);
    for (const to of steps) {
      const { error: e } = await db.rpc("article_transition", { p_id: id, p_to: to, p_note: note });
      if (!say(e)) break;
      setOpen((o) => (o ? { ...o, status: to } : o));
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
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Quản trị bài viết</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Vai trò: <strong>{stage.role}</strong> · Xác thực hai bước: <strong>{stage.strong ? "đã bật" : "chưa"}</strong></span>
          {!stage.strong && <button className={plain} onClick={enroll} disabled={busy}>Bật xác thực hai bước</button>}
          <button className={plain} onClick={signOut}>Đăng xuất</button>
        </div>
      </div>
      {lead && !stage.strong && <p className="mt-3 rounded-lg border border-neutral-300 px-3 py-2 text-sm">Duyệt, đăng và gỡ bài cần xác thực hai bước. Bật một lần, sau đó mỗi lần đăng nhập nhập thêm mã 6 số.</p>}
      {alert}
      {open ? (
        <div className="mt-6">
          {(() => {
            const at = pathIndex(open.status), seen = visibility(open.status);
            return (
              <div className="mb-4 rounded-xl border border-neutral-200 p-4">
                <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  {PATH.map((step, i) => (
                    <li key={step.status} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-2 ${i === at ? "font-bold" : i < at ? "text-neutral-700" : "text-neutral-600"}`}>
                      {i > 0 && <span aria-hidden="true" className="text-neutral-600">→</span>}
                      <span className={`rounded-full border px-3 py-1 ${i === at ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}>{i < at ? "✓ " : ""}{i === 0 && open.status !== "draft" && at === 0 ? STATUSES[open.status] : step.label}</span>
                    </li>
                  ))}
                </ol>
                <p role="status" className="mt-3 font-semibold">{seen.live ? "🟢" : "⚪"} {seen.text}</p>
                {seen.live && <p className="mt-1"><Link href={articlePath(open.draft.lang, open.draft.slug)} target="_blank" className="font-semibold underline">Xem bài trên web</Link></p>}
              </div>
            );
          })()}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {open.draft.id !== null && canPublishNow(open.status, stage.role, open.mine) && (
              <button className={primary} disabled={busy || !stage.strong || open.blocked} onClick={() => move(open.draft.id!, ["approved", "published"])}>Duyệt và đăng luôn</button>
            )}
            {open.draft.id !== null && nextSteps(open.status, stage.role, open.mine).map((s) => (
              <button key={s.to} className={s.to === "published" ? primary : plain} disabled={busy || (s.strong && !stage.strong) || (open.blocked && FORWARD.has(s.to))} onClick={() => move(open.draft.id!, [s.to])}>{s.label}</button>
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
          {/* Nói bằng chữ vì sao nút bị khoá: chú thích khi rê chuột không có trên điện thoại. */}
          {open.draft.id !== null && !stage.strong && nextSteps(open.status, stage.role, open.mine).some((s) => s.strong) && <p className="mb-4 text-sm text-red-700">Nút duyệt và đăng đang khoá vì phiên này chưa xác thực hai bước.</p>}
          {open.draft.id !== null && open.blocked && nextSteps(open.status, stage.role, open.mine).some((s) => FORWARD.has(s.to)) && <p className="mb-4 text-sm text-red-700">Bản đã lưu còn lỗi chặn; sửa theo khung kiểm ở cuối trang rồi lưu lại.</p>}
          <Editor key={`${open.draft.id ?? "new"}-${open.draft.lang}`} initial={open.draft} leagues={leagues} teams={teams} initialMatches={open.matches} loadMatches={loadMatches} authors={authors} searchKb={searchKb} suggestKb={suggestKb} reviewKb={stage.role === "owner" || stage.role === "editor" ? reviewKb : undefined} names={names} published={open.published} busy={busy}
            locked={!(open.status === "draft" || open.status === "changes_requested") || (stage.role === "writer" && !open.mine) || stage.role === "data"} onSave={save} onClose={() => setOpen(null)} />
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
          {items.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Lọc theo trạng thái">
              {([null, "submitted", "approved", "changes_requested", "draft", "published", "withdrawn"] as const).map((s) => {
                const n = s === null ? items.length : items.filter((x) => x.status === s).length;
                return n === 0 ? null : <li key={s ?? "all"}><button aria-pressed={only === s} onClick={() => setOnly(s)} className="min-h-11 rounded-full border border-neutral-300 px-4 text-sm font-semibold aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white">{s === null ? "Tất cả" : STATUSES[s]} <span className="font-normal opacity-80">{n}</span></button></li>;
              })}
            </ul>
          )}
          {items.some((x) => x.status === "submitted" || x.status === "approved") && lead && <p className="mt-3 text-sm font-semibold">{items.filter((x) => x.status === "submitted" || x.status === "approved").length} bài chưa lên web, đang chờ duyệt hoặc chờ đăng.</p>}
          {items.length === 0 ? <p className="mt-4 text-neutral-600">Chưa có bài nào.</p> : (
            <ul className="mt-4 divide-y divide-neutral-200 rounded-xl border border-neutral-200">
              {items.filter((x) => only === null || x.status === only).map((item) => (
                <li key={item.id}>
                  <button className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 text-left hover:bg-neutral-50" onClick={() => edit(item)}>
                    <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-xs font-semibold">{STATUSES[item.status]}</span>
                    <span className="text-xs font-semibold uppercase text-neutral-600">{item.lang}</span>
                    <span className="order-last basis-full font-semibold sm:order-none sm:min-w-0 sm:flex-1 sm:basis-0 sm:truncate">{item.title}</span>
                    {item.check_report && item.check_report.errors.length > 0 && <span className="text-xs text-red-700">{item.check_report.errors.length} lỗi chặn</span>}
                    <span className="text-xs text-neutral-600">{item.updated_at.slice(0, 10)}</span>
                  </button>
                  {item.review_note && item.status === "changes_requested" && <p className="px-3 pb-3 text-sm text-neutral-600">Ghi chú của người duyệt: {item.review_note}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
