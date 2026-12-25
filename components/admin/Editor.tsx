"use client";

import { useEffect, useState } from "react";
import { checkDraft, KINDS, LAYERS, matchLabel, slugify, type Draft, type Kind, type MatchOption, type Report } from "@/lib/admin/article";
import type { Layer } from "@/lib/article-check";
import { mergeFacts, type Fact } from "@/lib/fact-suggest";
import { citation, financeTopics, KB_CONFIDENCE, KB_KIND, kbCaution, type KbAction, type KbHit } from "@/lib/kb-view";

const field = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const label = "block text-sm font-semibold";
const small = "rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-50";

export type Option = { id: number; name: string };
type Props = { initial: Draft; leagues: Option[]; teams: Option[]; initialMatches: MatchOption[]; loadMatches: (teamId: number) => Promise<MatchOption[]>; authors: Option[]; /** Tra kho tri thức; không khai thì ẩn mục tra. */ searchKb?: (query: string, lang: string) => Promise<KbHit[]>; /** Gợi ý mục kho theo chủ đề của bài; gọi tự động sau khi gợi ý dữ kiện. */ suggestKb?: (topics: string[], lang: string) => Promise<KbHit[]>; /** Chỉ khai cho người được duyệt mục kho. */ reviewKb?: (id: number, action: KbAction) => Promise<void>; names: string[]; published: string[]; locked: boolean; busy: boolean; onSave: (draft: Draft, report: Report) => void; onClose: () => void };

/** Biểu mẫu soạn bài có cấu trúc. Bộ kiểm chạy lại sau mỗi lần gõ; còn lỗi chặn thì vẫn lưu nháp được nhưng không gửi duyệt được. */
export function Editor({ initial, leagues, teams, initialMatches, loadMatches, authors, searchKb, suggestKb, reviewKb, names, published, locked, busy, onSave, onClose }: Props) {
  const [d, setD] = useState<Draft>(initial);
  const [matches, setMatches] = useState<MatchOption[]>(initialMatches);
  const num = (v: string) => (v ? Number(v) : null);
  // Đổi đội thì bỏ trận đã chọn (trận thuộc đội cũ) rồi nạp các trận quanh hôm nay của đội mới.
  async function pickTeam(id: number | null) {
    setD((old) => ({ ...old, team_id: id, match_id: null }));
    setMatches(id === null ? [] : await loadMatches(id));
  }
  const [kbQuery, setKbQuery] = useState("");
  const [kb, setKb] = useState<{ state: "idle" | "busy" | "done" | "failed"; hits: KbHit[] }>({ state: "idle", hits: [] });
  async function lookUp() {
    if (!searchKb || kbQuery.trim() === "") return;
    setKb({ state: "busy", hits: [] });
    try {
      setKb({ state: "done", hits: await searchKb(kbQuery, d.lang) });
    } catch {
      setKb({ state: "failed", hits: [] });
    }
  }
  const [related, setRelated] = useState<KbHit[]>([]);
  // Mở bài gắn với một trận hoặc một đội là có ngay các mục kho liên quan, kể cả khi bài đang khoá chờ duyệt: người duyệt cũng cần chúng.
  // Đây là phần thêm: lỗi mạng hay kho chưa có hàm thì bỏ qua, không báo lỗi.
  const target = d.match_id !== null ? `match=${d.match_id}` : d.team_id !== null ? `team=${d.team_id}` : null;
  useEffect(() => {
    let current = true;
    if (!suggestKb || target === null) return;
    fetch(`/goi-y-du-kien?${target}&lang=${d.lang}`)
      .then((res) => res.json() as Promise<{ topics?: string[]; rules?: string }>)
      // Điều lệ xếp hạng của giải đứng đầu: viết "chỉ cần hoà là đủ" mà sai điều lệ là lỗi nặng nhất của một bài nhận định.
      .then(async (data) => {
        const [rules, rest] = await Promise.all([data.rules ? suggestKb([data.rules], d.lang) : [], data.topics?.length ? suggestKb(data.topics, d.lang) : []]);
        return [...rules.slice(0, 1), ...rest.filter((h) => !rules.slice(0, 1).some((r) => r.id === h.id))];
      })
      .then((hits) => { if (current) setRelated(hits); }, () => { if (current) setRelated([]); });
    return () => { current = false; };
  }, [target, d.lang, suggestKb]);
  // Bài tài chính không gắn trận hay đội: lấy chủ đề từ tiêu đề và tóm tắt, chờ người viết ngừng gõ rồi mới hỏi kho.
  const money = target === null && d.kind === "finance" ? financeTopics(`${d.title} ${d.summary}`).join("|") : "";
  useEffect(() => {
    let current = true;
    if (!suggestKb || target !== null) return;
    const timer = setTimeout(() => {
      (money ? suggestKb(money.split("|"), d.lang) : Promise.resolve<KbHit[]>([])).then((hits) => { if (current) setRelated(hits); }, () => { if (current) setRelated([]); });
    }, money ? 600 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [money, target, d.lang, suggestKb]);
  async function review(h: KbHit, action: KbAction) {
    if (!reviewKb) return;
    try {
      await reviewKb(h.id, action);
      const next = action === "publish" ? ("published" as const) : ("reviewed" as const);
      const apply = (list: KbHit[]) => (action === "deprecate" ? list.filter((x) => x.id !== h.id) : list.map((x) => (x.id === h.id ? { ...x, status: next } : x)));
      setKb((k) => ({ ...k, hits: apply(k.hits) }));
      setRelated(apply);
    } catch {
      setKb((k) => ({ ...k, state: "failed" }));
    }
  }
  const entry = (h: KbHit) => {
    const cite = citation(h), caution = kbCaution(h);
    return (
      <li key={h.id} className="rounded-lg border border-neutral-200 p-3">
        <p className="text-xs font-semibold text-neutral-600">{KB_KIND[h.kind]} · {KB_CONFIDENCE[h.confidence]}{h.status === "draft" ? "" : h.status === "published" ? " · Đang công khai" : " · Đã duyệt"}</p>
        <p className="mt-1 font-semibold">{h.title}</p>
        <p className="mt-1 text-sm">{h.body}</p>
        {cite && <p className="mt-2 text-sm text-neutral-600">Nguồn: {cite}</p>}
        {caution && <p className="mt-1 text-sm font-semibold text-amber-800">{caution}</p>}
        {reviewKb && (
          <div className="mt-2 flex flex-wrap gap-2">
            {h.status === "draft" && <button type="button" className={small} onClick={() => void review(h, "review")}>Duyệt mục này</button>}
            {h.status === "reviewed" && <button type="button" className={small} onClick={() => { if (window.confirm("Đăng mục này lên trang Kiến thức cho mọi người đọc?")) void review(h, "publish"); }}>Đăng công khai</button>}
            {h.status === "published" && <button type="button" className={small} onClick={() => void review(h, "unpublish")}>Gỡ khỏi trang công khai</button>}
            <button type="button" className={small} onClick={() => { if (window.confirm("Đánh dấu mục này là lỗi thời? Mục sẽ không còn được gợi ý.")) void review(h, "deprecate"); }}>Đánh dấu lỗi thời</button>
          </div>
        )}
      </li>
    );
  };
  const [hint, setHint] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  // Lấy các con số đang hiện trên trang của trận (hoặc đội) đã gắn rồi gộp vào bảng dữ kiện.
  async function suggest() {
    const target = d.match_id !== null ? `match=${d.match_id}` : `team=${d.team_id}`;
    setSuggesting(true);
    setHint("");
    try {
      const res = await fetch(`/goi-y-du-kien?${target}&lang=${d.lang}`);
      const data = (await res.json()) as { facts?: Fact[]; topics?: string[]; note?: string; error?: string };
      if (!res.ok || !data.facts) setHint(data.error ?? "Không lấy được gợi ý.");
      else if (data.facts.length === 0) setHint(data.note ?? "Chưa có số liệu để gợi ý.");
      else { const facts = data.facts; setD((old) => ({ ...old, facts: mergeFacts(old.facts, facts) })); setHint(`Đã điền ${facts.length} dữ kiện từ số liệu trên trang. Bỏ những dòng bài không dùng tới.`); }
    } catch { setHint("Không lấy được gợi ý. Kiểm tra mạng rồi thử lại."); }
    setSuggesting(false);
  }
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((old) => ({ ...old, [key]: value }));
  const report = checkDraft(d, names, published);
  const count = (text: string) => <span className="ml-2 font-normal text-neutral-600">{text.trim().length} ký tự</span>;
  const rows = <T,>(key: "sections" | "facts" | "faq", list: T[], i: number, patch: Partial<T>) => set(key, list.map((row, j) => (j === i ? { ...row, ...patch } : row)) as never);
  const drop = <T,>(key: "sections" | "facts" | "faq", list: T[], i: number) => set(key, list.filter((_, j) => j !== i) as never);

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); onSave(d, { ...report, checked_at: new Date().toISOString() }); }}>
      <fieldset disabled={locked || busy} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>Ngôn ngữ
            <select className={field} value={d.lang} disabled={d.id !== null} onChange={(e) => set("lang", e.target.value as Draft["lang"])}>
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className={label}>Loại bài
            <select className={field} value={d.kind} onChange={(e) => set("kind", e.target.value as Kind)}>
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={label}>Tác giả
            <select className={field} value={d.author_id ?? ""} onChange={(e) => set("author_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">Chọn tác giả</option>
              {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        </div>
        <section>
          <h3 className="font-semibold">Gắn với</h3>
          <p className="text-sm text-neutral-600">Không bắt buộc. Bài gắn với đội hay trận nào thì hiện thêm ở trang của đội, trận đó.</p>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            <label className={label}>Giải
              <select className={field} value={d.competition_id ?? ""} onChange={(e) => set("competition_id", num(e.target.value))}>
                <option value="">Không gắn</option>
                {leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
            <label className={label}>Đội
              <select className={field} value={d.team_id ?? ""} onChange={(e) => void pickTeam(num(e.target.value))}>
                <option value="">Không gắn</option>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className={label}>Trận (chọn đội trước)
              <select className={field} value={d.match_id ?? ""} disabled={d.team_id === null} onChange={(e) => set("match_id", num(e.target.value))}>
                <option value="">Không gắn</option>
                {matches.map((m) => <option key={m.id} value={m.id}>{matchLabel(m)}</option>)}
              </select>
            </label>
          </div>
        </section>
        <label className={label}>Tiêu đề
          <input className={field} value={d.title} onChange={(e) => setD((old) => ({ ...old, title: e.target.value, slug: old.id === null && old.slug === slugify(old.title) ? slugify(e.target.value) : old.slug }))} />
        </label>
        <label className={label}>Đường dẫn
          <input className={field} value={d.slug} onChange={(e) => set("slug", e.target.value)} />
        </label>
        <label className={label}>Tóm tắt (hiện ở danh sách bài){count(d.summary)}
          <textarea className={field} rows={2} value={d.summary} onChange={(e) => set("summary", e.target.value)} />
        </label>
        <label className={label}>Hộp trả lời (câu trả lời ngắn cho câu hỏi chính của bài){count(d.answer_box)}
          <textarea className={field} rows={3} value={d.answer_box} onChange={(e) => set("answer_box", e.target.value)} />
        </label>

        <section>
          <h3 className="font-semibold">Bảng dữ kiện</h3>
          <p className="text-sm text-neutral-600">Mọi con số trong bài phải có ở đây. Người duyệt đối chiếu bảng này với số trên trang.</p>
          {d.facts.map((f, i) => (
            <div key={i} className="mt-2 grid grid-cols-[1fr_8rem_auto] gap-2">
              <input className={field} aria-label={`Nhãn dữ kiện ${i + 1}`} placeholder="Ví dụ: Điểm của Arsenal" value={f.label} onChange={(e) => rows("facts", d.facts, i, { label: e.target.value })} />
              <input className={field} aria-label={`Giá trị dữ kiện ${i + 1}`} placeholder="42" value={f.value} onChange={(e) => rows("facts", d.facts, i, { value: e.target.value })} />
              <button type="button" className={small} onClick={() => drop("facts", d.facts, i)}>Bỏ</button>
            </div>
          ))}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className={small} onClick={() => set("facts", [...d.facts, { label: "", value: "" }])}>Thêm dữ kiện</button>
            <button type="button" className={small} disabled={suggesting || (d.match_id === null && d.team_id === null)} title={d.match_id === null && d.team_id === null ? "Gắn bài với một đội hoặc một trận trước" : undefined} onClick={() => void suggest()}>{suggesting ? "Đang lấy số…" : "Gợi ý dữ kiện từ số liệu"}</button>
          </div>
          {hint && <p role="status" className="mt-2 text-sm text-neutral-600">{hint}</p>}
        </section>

      </fieldset>

      {/* Nằm ngoài phần bị khoá: người duyệt mở bài đang chờ duyệt vẫn tra và duyệt mục kho được. */}
      {searchKb && (
        <section>
          <h3 className="font-semibold">Tra kho tri thức</h3>
          <p className="text-sm text-neutral-600">Nhận định, phương pháp và điều lệ đã có nguồn dẫn. Gõ không dấu cũng được. Dùng ý thì viết lại bằng lời của mình và ghi nguồn ở mục Nguồn.</p>
          <div className="mt-2 flex gap-2">
            <input className={field} type="search" aria-label="Từ khoá tra kho tri thức" placeholder="Ví dụ: sân nhà, lên hạng, hoà" value={kbQuery}
              onChange={(e) => setKbQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookUp(); } }} />
            <button type="button" className={`${small} shrink-0`} disabled={kb.state === "busy" || kbQuery.trim() === ""} onClick={() => void lookUp()}>{kb.state === "busy" ? "Đang tra…" : "Tra"}</button>
          </div>
          <div role="status" className="mt-2 text-sm text-neutral-600">
            {kb.state === "failed" && "Không tra được lúc này. Thử lại sau."}
            {kb.state === "done" && (kb.hits.length === 0 ? "Chưa có mục nào khớp. Thử từ khoá ngắn hơn." : `${kb.hits.length} mục khớp.`)}
          </div>
          {kb.hits.length > 0 && (
            <ul className="mt-2 space-y-2">
              {kb.hits.map(entry)}
            </ul>
          )}
          {related.length > 0 && (
            <>
              <h4 className="mt-4 text-sm font-semibold">Liên quan tới bài này</h4>
              <p className="text-sm text-neutral-600">{target === null ? "Chọn tự động theo chủ đề trong tiêu đề và tóm tắt của bài." : "Chọn tự động theo các dữ kiện đáng nói của trận hoặc đội bài đang gắn."}</p>
              <ul className="mt-2 space-y-2">{related.filter((h) => !kb.hits.some((x) => x.id === h.id)).map(entry)}</ul>
            </>
          )}
        </section>
      )}

      <fieldset disabled={locked || busy} className="space-y-5">
        <section>
          <h3 className="font-semibold">Thân bài</h3>
          <p className="text-sm text-neutral-600">Mỗi phần thuộc một lớp. Các đoạn cách nhau một dòng trống.</p>
          {d.sections.map((s, i) => (
            <div key={i} className="mt-3 space-y-2 rounded-xl border border-neutral-200 p-3">
              <div className="grid grid-cols-[9rem_1fr_auto] gap-2">
                <select className={field} aria-label={`Lớp của phần ${i + 1}`} value={s.layer} onChange={(e) => rows("sections", d.sections, i, { layer: e.target.value as Layer })}>
                  {Object.entries(LAYERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input className={field} aria-label={`Tiêu đề phần ${i + 1}`} placeholder="Tiêu đề phần" value={s.heading} onChange={(e) => rows("sections", d.sections, i, { heading: e.target.value })} />
                <button type="button" className={small} onClick={() => drop("sections", d.sections, i)}>Bỏ</button>
              </div>
              <textarea className={field} aria-label={`Nội dung phần ${i + 1}`} rows={8} value={s.text} onChange={(e) => rows("sections", d.sections, i, { text: e.target.value })} />
            </div>
          ))}
          <button type="button" className={`${small} mt-2`} onClick={() => set("sections", [...d.sections, { layer: "data", heading: "", text: "" }])}>Thêm phần</button>
        </section>

        <section>
          <h3 className="font-semibold">Hỏi đáp</h3>
          {d.faq.map((f, i) => (
            <div key={i} className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input className={field} aria-label={`Câu hỏi ${i + 1}`} placeholder="Câu hỏi" value={f.q} onChange={(e) => rows("faq", d.faq, i, { q: e.target.value })} />
              <input className={field} aria-label={`Trả lời ${i + 1}`} placeholder="Trả lời" value={f.a} onChange={(e) => rows("faq", d.faq, i, { a: e.target.value })} />
              <button type="button" className={small} onClick={() => drop("faq", d.faq, i)}>Bỏ</button>
            </div>
          ))}
          <button type="button" className={`${small} mt-2`} onClick={() => set("faq", [...d.faq, { q: "", a: "" }])}>Thêm hỏi đáp</button>
        </section>

        <label className={label}>Nguồn dẫn (mỗi dòng: Tên nguồn | https://…)
          <textarea className={field} rows={3} value={d.sources} onChange={(e) => set("sources", e.target.value)} />
        </label>
        <label className={label}>Tiêu đề SEO{count(d.seo_title)}
          <input className={field} value={d.seo_title} onChange={(e) => set("seo_title", e.target.value)} />
        </label>
        <label className={label}>Mô tả SEO{count(d.seo_description)}
          <textarea className={field} rows={2} value={d.seo_description} onChange={(e) => set("seo_description", e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={d.noindex} onChange={(e) => set("noindex", e.target.checked)} />
          Không cho công cụ tìm kiếm lập chỉ mục bài này
        </label>
      </fieldset>

      <section aria-live="polite" className="rounded-xl border border-neutral-200 p-3">
        <h3 className="font-semibold">Bộ kiểm trước khi đăng</h3>
        {report.errors.length === 0 ? <p className="mt-1 text-sm text-green-700">Không còn lỗi chặn. Bài gửi duyệt được.</p> : (
          <ul className="mt-1 space-y-1 text-sm text-red-700">{report.errors.map((e, i) => <li key={i}><strong>{e.where}:</strong> {e.message}</li>)}</ul>
        )}
        {report.warnings.length > 0 && <ul className="mt-2 space-y-1 text-sm text-neutral-600">{report.warnings.map((w, i) => <li key={i}><strong>Nhắc – {w.where}:</strong> {w.message}</li>)}</ul>}
      </section>

      <div className="flex flex-wrap gap-2">
        {!locked && <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-50">{busy ? "Đang lưu…" : "Lưu nháp"}</button>}
        <button type="button" className="min-h-11 rounded-lg border border-neutral-300 px-4 font-semibold" onClick={onClose}>Về danh sách</button>
      </div>
    </form>
  );
}
