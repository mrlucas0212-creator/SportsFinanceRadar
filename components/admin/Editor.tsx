"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { backupKey, dropBackup, readBackup, writeBackup } from "@/lib/admin/backup";
import { intentClash, type DeskItem } from "@/lib/admin/desk";
import { vnMoment } from "@/lib/admin/time";
import { fieldOfPlace, goTo } from "@/lib/admin/go-to";
import dynamic from "next/dynamic";
import type { Part } from "@/components/admin/RichField";
import { ImagePanel, type RichTools } from "@/components/admin/insert";
import { Weave } from "@/components/admin/Weave";
import { applyIdea, linkIdeas, numberIdeas } from "@/lib/admin/weave";
import { canTie, hrefsOf, imageUrl, inlineText, plainBody, renameFact } from "@/lib/rich";
import { ScoreCard } from "@/components/admin/ScoreCard";
import { pointsOf, scoreFor } from "@/lib/admin/score";
import { bodyOf, checkDraft, groupFindings, STATUSES, KINDS, LAYERS, matchLabel, slugify, type Draft, type Kind, type MatchOption, type Report } from "@/lib/admin/article";
import type { Layer } from "@/lib/article-check";
import type { SiteNumbers } from "@/lib/fact-read";
import { factStates, mergeFacts, type Fact, type SiteView } from "@/lib/fact-suggest";
import { canLive, type LiveFact } from "@/lib/live-facts";
import { citation, financeTopics, KB_CONFIDENCE, KB_KIND, kbCaution, type KbAction, type KbHit } from "@/lib/kb-view";

// Bộ soạn chỉ chạy ở trình duyệt: để ngoài gói của máy chủ, vì máy chủ không bao giờ vẽ nó.
const RichField = dynamic(() => import("@/components/admin/RichField"), { ssr: false, loading: () => <div className="min-h-44 rounded-lg border border-neutral-300" /> });

const field = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const label = "block text-sm font-semibold";
/** Ô chữ tự cao theo nội dung; trình duyệt chưa hỗ trợ thì vẫn kéo được như thường. */
const area = `${field} [field-sizing:content]`;
const box = "rounded-xl border border-neutral-200 px-3";
const fold = "flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 py-2 font-semibold";
const small = "rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-40";

export type Option = { id: number; name: string };
type Props = { initial: Draft; leagues: Option[]; teams: Option[]; initialMatches: MatchOption[]; loadMatches: (teamId: number) => Promise<MatchOption[]>; authors: Option[]; /** Tra kho tri thức; không khai thì ẩn mục tra. */ searchKb?: (query: string, lang: string) => Promise<KbHit[]>; /** Gợi ý mục kho theo chủ đề của bài; gọi tự động sau khi gợi ý dữ kiện. */ suggestKb?: (topics: string[], lang: string) => Promise<KbHit[]>; /** Chỉ khai cho người được duyệt mục kho. */ reviewKb?: (id: number, action: KbAction) => Promise<void>; names: string[]; tools: RichTools; published: string[]; /** Mọi bài trong kho, để báo khi hai bài nhắm cùng một ý. */ others: readonly DeskItem[]; locked: boolean; busy: boolean; saveLabel: string; /** Trả true khi đã lưu xong. */ onSave: (draft: Draft, report: Report) => Promise<boolean>; onDirty: (dirty: boolean) => void; /** Bản cũ vừa chọn trong lịch sử, để đổ vào biểu mẫu. */ restored: Draft | null; preview: (draft: Draft) => Promise<{ node: ReactNode } | { error: string }>; onClose: () => void };

/** Biểu mẫu soạn bài có cấu trúc. Bộ kiểm chạy lại sau mỗi lần gõ; còn lỗi chặn thì vẫn lưu nháp được nhưng không gửi duyệt được. */
export function Editor({ initial, leagues, teams, initialMatches, loadMatches, authors, searchKb, suggestKb, reviewKb, names, tools, published, others, locked, busy, saveLabel, onSave, onDirty, preview, restored, onClose }: Props) {
  const [d, setD] = useState<Draft>(initial);
  // Đổ bản cũ vào biểu mẫu mà không coi là đã lưu: phần khác bản đang lưu vẫn hiện "Có phần chưa lưu".
  const [seen, setSeen] = useState<Draft | null>(null);
  if (restored !== seen) {
    setSeen(restored);
    if (restored) setD({ ...restored, id: initial.id, translation_group: initial.translation_group, lang: initial.lang });
  }
  const dirty = !locked && JSON.stringify({ ...d, id: null }) !== JSON.stringify({ ...initial, id: null });
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  // Mất mạng, lỡ đóng thẻ hay hết phiên thì chữ vẫn còn trên máy này cho tới khi lưu được.
  const store = backupKey(initial.id, initial.lang);
  const [backup, setBackup] = useState(() => (locked ? null : readBackup(store, initial)));
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => writeBackup(store, d), 800);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => { clearTimeout(timer); window.removeEventListener("beforeunload", warn); };
  }, [d, dirty, store]);
  const sheet = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState<{ node: ReactNode } | { error: string } | null>(null);
  async function openPreview() {
    setShown(null);
    sheet.current?.showModal();
    try { setShown(await preview(d)); } catch { setShown({ error: "Không dựng được bản xem trước. Kiểm tra mạng rồi thử lại." }); }
  }
  // Số đang có trên trang của trận hoặc đội đã gắn, để đối chiếu bảng dữ kiện. null: chưa lấy được, không kết luận gì.
  const [site, setSite] = useState<{ target: string; views: SiteView[] } | null>(null);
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
  // Bài sau trận hỏi số sau trận; các loại khác hỏi số trước giờ bóng lăn.
  const target = d.match_id !== null ? `match=${d.match_id}${d.kind === "recap" ? "&after=1" : ""}` : d.team_id !== null ? `team=${d.team_id}` : null;
  useEffect(() => {
    let current = true;
    if (!suggestKb || target === null) return;
    fetch(`/goi-y-du-kien?${target}&lang=${d.lang}`)
      .then((res) => res.json() as Promise<{ facts?: Fact[]; numbers?: SiteNumbers[]; topics?: string[]; rules?: string }>)
      // Dòng gợi ý so theo nhãn; bộ số thô để đọc hiểu cả nhãn người viết tự đặt.
      .then((data) => { if (current && data.facts?.length) setSite({ target: `${target}|${d.lang}`, views: [{ facts: data.facts, numbers: data.numbers?.[0] }, ...(data.numbers ?? []).slice(1).map((numbers) => ({ facts: [], numbers }))] }); return data; })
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
  // Số tự cập nhật cho bài giải thích: trang đang có những số nào, kèm mã tham chiếu.
  const liveQuery = canLive(d.kind) ? `live=1&lang=${d.lang}${d.team_id === null ? "" : `&team=${d.team_id}`}` : null;
  const [live, setLive] = useState<{ query: string; list: LiveFact[] } | null>(null);
  useEffect(() => {
    let current = true;
    if (liveQuery === null) return;
    fetch(`/goi-y-du-kien?${liveQuery}`).then((res) => res.json() as Promise<{ live?: LiveFact[] }>).then((data) => { if (current) setLive({ query: liveQuery, list: data.live ?? [] }); }, () => { if (current) setLive({ query: liveQuery, list: [] }); });
    return () => { current = false; };
  }, [liveQuery]);
  const liveList = live !== null && live.query === liveQuery ? live.list : null;
  const [hint, setHint] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  // Lấy các con số đang hiện trên trang của trận (hoặc đội) đã gắn rồi gộp vào bảng dữ kiện.
  async function suggest() {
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
  const states = site !== null && site.target === `${target}|${d.lang}` ? factStates(d.facts, site.views, d.lang) : null;
  const manual = states?.filter((s, i) => s.state === "manual" && d.facts[i]!.value.trim() && !d.facts[i]!.live).length ?? 0;
  // Liên kết trong trang mà mở ra 404 thì chặn đăng: người đọc và máy tìm kiếm đều mất lối. Mỗi địa chỉ chỉ hỏi một lần.
  const [dead, setDead] = useState<Record<string, boolean>>({});
  const inside = hrefsOf(bodyOf(d)).filter((h) => h.startsWith("/")).join(" ");
  useEffect(() => {
    let current = true;
    const ask = inside.split(" ").filter((h) => h && !(h in dead));
    if (ask.length === 0) return;
    const timer = setTimeout(() => {
      void Promise.all(ask.map((h) => fetch(h, { method: "HEAD" }).then((r) => [h, r.status === 404 || r.status === 410] as const, () => null)))
        .then((got) => { const known = got.filter((x) => x !== null); if (current && known.length > 0) setDead((old) => ({ ...old, ...Object.fromEntries(known) })); });
    }, 600);
    return () => { current = false; clearTimeout(timer); };
  }, [inside, dead]);
  // Đổi nhãn một dòng dữ kiện thì con số đã gắn trong bài đi theo. `held`: nhãn mà bài đang dùng, vì lúc gõ dở nhãn có thể trống hoặc trùng dòng khác.
  const held = useRef("");
  const relabel = (i: number, next: string) => {
    const to = next.trim(), from = held.current, facts = d.facts.map((f, j) => (j === i ? { ...f, label: next } : f));
    if (!from || from === to || !canTie(to) || d.facts.some((f, j) => j !== i && (f.label.trim() === to || f.label.trim() === from))) return set("facts", facts);
    held.current = to;
    setD((old) => ({ ...old, facts, answer_box: renameFact(old.answer_box, from, to), sections: old.sections.map((s) => ({ ...s, text: renameFact(s.text, from, to) })) }));
  };
  const fullReport = (draft: Draft): Report => {
    const base = checkDraft(draft, names, published), clash = intentClash(draft, others);
    const drift = states?.flatMap((s, i) => (s.state === "drift" ? [{ where: `Dữ kiện ${i + 1}`, message: `Bài ghi ${draft.facts[i]?.value}, trang đang là ${s.now}. Cập nhật số hoặc đổi nhãn cho đúng thời điểm.` }] : s.state === "off" ? [{ where: `Dữ kiện ${i + 1}`, message: `Bài ghi ${draft.facts[i]?.value}: ${s.why}. Sửa lại cho khớp số trên trang.` }] : [])) ?? [];
    const gone = draft.sections.flatMap((s, i) => hrefsOf(bodyOf({ ...draft, sections: [s] })).filter((h) => dead[h]).map((h) => ({ where: `Phần ${i + 1}`, message: `Liên kết ${h} không mở được (trang không tồn tại).` })));
    return { ...base, errors: [...base.errors, ...gone], warnings: [...drift, ...(clash ? [{ where: "Trùng ý", message: `${clash.why === "match" ? "Đã có bài cùng loại về trận này" : "Tiêu đề nhắm cùng một ý với bài"}: "${clash.other.title}" (${STATUSES[clash.other.status].toLowerCase()}). Nên gộp hoặc đổi góc.` }] : []), ...base.warnings] };
  };
  const scoreIt = (draft: Draft, checked: Report) => {
    const m = matches.find((x) => x.id === draft.match_id);
    return scoreFor(draft, checked, { pair: m ? [m.home, m.away] : null, author: authors.find((a) => a.id === draft.author_id)?.name ?? null, clash: intentClash(draft, others)?.other.title ?? null });
  };
  // Kiểm sau khi gõ xong một nhịp: so trùng với cả kho bài không được làm chậm ô nhập.
  const settled = useDeferredValue(d);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `fullReport` chỉ đọc các giá trị đã liệt kê.
  const report = useMemo(() => fullReport(settled), [settled, names, published, others, site, dead]);
  const ideas = useMemo(() => ({ links: linkIdeas(settled, tools.targets), numbers: numberIdeas(settled) }), [settled, tools]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `scoreIt` chỉ đọc các giá trị đã liệt kê.
  const score = useMemo(() => scoreIt(settled, report), [settled, report, matches, authors, others]);
  const count = (text: string) => <span className="ml-2 font-normal text-neutral-600">{text.trim().length} ký tự</span>;
  const rows = <T,>(key: "sections" | "facts" | "faq", list: T[], i: number, patch: Partial<T>) => set(key, list.map((row, j) => (j === i ? { ...row, ...patch } : row)) as never);
  const drop = <T,>(key: "sections" | "facts" | "faq", list: T[], i: number) => set(key, list.filter((_, j) => j !== i) as never);

  const picked = matches.find((m) => m.id === d.match_id);
  // Bảng dữ kiện có thể gọi đội bằng tên ngắn: lấy đúng cách gọi đang có trong nhãn.
  const called = (name: string) => tools.targets.find((t) => t.phrases.includes(name))?.phrases.find((p) => d.facts.some((f) => f.label.includes(p))) ?? name;
  const pair = picked ? ([called(picked.home), called(picked.away)] as const) : null;
  const addFact = (f: Fact) => setD((old) => ({ ...old, facts: [...old.facts, f] }));
  // Đổi thứ tự, bỏ hay cắt phần thì dựng lại các ô soạn: lịch sử hoàn tác của ô này không được trộn chữ của phần khác.
  const [turn, setTurn] = useState(0);
  const reorder = (sections: Draft["sections"]) => { set("sections", sections); setTurn((n) => n + 1); };
  const [cut, setCut] = useState<{ count: number; before: Pick<Draft, "sections" | "title"> } | null>(null);
  const body = useRef<HTMLElement>(null);
  const onSplit = (i: number, parts: Part[]) => {
    // Tài liệu dán vào mở bằng tên bài: dùng luôn làm tiêu đề nếu bài chưa có.
    const named = !d.title.trim() && parts.length > 1 && parts[0]!.heading && !parts[0]!.text ? parts[0]!.heading : null, fresh = named ? parts.slice(1) : parts;
    setCut({ count: fresh.length, before: { sections: d.sections, title: d.title } });
    let at = i + 1; // vị trí phần mới đầu tiên
    setD((old) => {
      const here = old.sections[i]!, blank = !here.heading.trim() && !here.text.trim();
      at = blank ? i : i + 1;
      return { ...old, ...(named && { title: named, slug: old.id === null && old.slug === "" ? slugify(named) : old.slug }), sections: [...old.sections.slice(0, blank ? i : i + 1), ...fresh.map((p) => ({ layer: here.layer, ...p })), ...old.sections.slice(i + 1)] };
    });
    setTurn((n) => n + 1);
    // Con trỏ tới tiêu đề còn trống đầu tiên, để gõ tiếp ngay.
    setTimeout(() => { const heads = [...(body.current?.querySelectorAll<HTMLInputElement>("input[aria-label^='Tiêu đề phần']") ?? [])]; (heads.slice(at, at + fresh.length).find((h) => !h.value) ?? heads[at])?.focus(); }, 60);
  };
  // Ctrl S lưu dù con trỏ đang ở đâu, và không mở hộp lưu trang của trình duyệt.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const save = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "s") return; e.preventDefault(); if (!locked && !busy && !sheet.current?.open) form.current?.requestSubmit(); };
    window.addEventListener("keydown", save);
    return () => window.removeEventListener("keydown", save);
  }, [locked, busy]);
  const [covering, setCovering] = useState(false);
  const total = useMemo(() => { const b = plainBody(bodyOf(settled)); return [settled.summary, b.answer_box, ...b.sections.flatMap((s) => [s.heading, ...s.paragraphs]), ...b.faq.flatMap((f) => [f.q, f.a])].join(" ").split(/\s+/).filter(Boolean).length; }, [settled]);
  const about = [d.lang === "vi" ? "Tiếng Việt" : "Tiếng Anh", KINDS[d.kind], picked ? `${picked.home} – ${picked.away}` : teams.find((t) => t.id === d.team_id)?.name ?? leagues.find((l) => l.id === d.competition_id)?.name, authors.find((a) => a.id === d.author_id)?.name ?? "chưa chọn tác giả"].filter(Boolean).join(" · ");
  // Bài mới mở sẵn mọi mục; bài đã lưu thì gập phần thiết lập và bảng dữ kiện, trừ khi có số lệch với trang.
  const [fresh] = useState(initial.id === null);
  const drifted = states?.filter((s) => s.state === "drift" || s.state === "off").length ?? 0;
  // Bảng tự mở khi có số lệch, và ở nguyên đó sau khi sửa xong: không gập lại dưới tay người đang sửa.
  const [wasOff, setWasOff] = useState(false);
  if (drifted > 0 && !wasOff) setWasOff(true);

  return (
    <form className="space-y-5" ref={form} onSubmit={(e) => { e.preventDefault(); const checked = fullReport(d); void onSave(d, { ...checked, score: pointsOf(scoreIt(d, checked)), checked_at: new Date().toISOString() }).then((ok) => { if (ok) { dropBackup(store); setBackup(null); } }); }}>
      {backup && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-900 p-3 text-sm">
          <p className="min-w-0 flex-1 font-semibold">Máy này còn một bản chưa lưu, gõ lúc {vnMoment(backup.at)}.</p>
          <button type="button" className={small} onClick={() => { setD({ ...backup.draft, id: initial.id, translation_group: initial.translation_group }); setBackup(null); }}>Khôi phục</button>
          <button type="button" className={small} onClick={() => { dropBackup(store); setBackup(null); }}>Bỏ bản đó</button>
        </div>
      )}
      <dialog ref={sheet} aria-label="Xem trước bài" className="m-auto h-[92dvh] w-[min(100vw-1rem,52rem)] rounded-xl bg-white p-0 text-neutral-900 backdrop:bg-black/60">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-2">
          <p className="text-sm font-semibold">Xem trước, gồm cả phần chưa lưu. Người đọc chưa thấy bản này.</p>
          <button type="button" className={`${small} min-h-11 shrink-0`} onClick={() => sheet.current?.close()}>Đóng</button>
        </div>
        <div className="p-4">
          <div className="mb-6 rounded-xl border border-neutral-200 p-3">
            <p className="text-xs font-semibold text-neutral-600">Trên trang kết quả tìm kiếm</p>
            <p className="mt-1 text-lg text-accent [overflow-wrap:anywhere]">{d.seo_title || "(Chưa có tiêu đề SEO)"}</p>
            <p className="text-sm text-neutral-600 [overflow-wrap:anywhere]">{d.seo_description || "(Chưa có mô tả SEO)"}</p>
          </div>
          {shown === null ? <p role="status">Đang dựng bản xem trước…</p> : "error" in shown ? <p role="alert" className="text-red-700">{shown.error}</p>
            // Liên kết trong bản xem trước không được đưa người viết rời khỏi biểu mẫu.
            : <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) { e.preventDefault(); e.stopPropagation(); } }}>{shown.node}</div>}
        </div>
      </dialog>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
      <fieldset disabled={locked || busy} className="min-w-0 space-y-5">
        <details open={fresh} className={box}>
          <summary className={fold}>Thiết lập bài<span className="min-w-0 text-sm font-normal text-neutral-600 [overflow-wrap:anywhere]">{about}</span></summary>
          <div className="space-y-4 pb-3">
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
            <select data-o="author" className={field} value={d.author_id ?? ""} onChange={(e) => set("author_id", e.target.value ? Number(e.target.value) : null)}>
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
              <select data-o="competition" className={field} value={d.competition_id ?? ""} onChange={(e) => set("competition_id", num(e.target.value))}>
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
          </div>
        </details>
        <label className={label}>Tiêu đề{count(d.title)}
          <input data-o="title" aria-label="Tiêu đề" className={`${field} text-lg font-semibold`} value={d.title} onChange={(e) => setD((old) => ({ ...old, title: e.target.value, slug: old.id === null && old.slug === slugify(old.title) ? slugify(e.target.value) : old.slug }))} />
        </label>
        <section data-o="cover" aria-label="Ảnh bìa" className="scroll-mt-4" onDragOver={(e) => e.preventDefault()}>
          <h3 className="text-sm font-semibold">Ảnh bìa<span className="ml-2 font-normal text-neutral-600">{d.match_id !== null ? "không bắt buộc; để trống thì dùng hình của trận" : "đầu bài, thẻ tin và thẻ chia sẻ"}</span></h3>
          {covering ? <div className="mt-1 rounded-lg border border-neutral-300 p-3"><ImagePanel cover tools={tools} start={d.cover} done={(cover) => { set("cover", cover); setCovering(false); }} close={() => setCovering(false)} /></div>
            : d.cover ? (
              <div className="mt-1 flex flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl(tools.imageBase, d.cover.file, 800)} alt={d.cover.alt} className="aspect-video w-40 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 text-sm">{d.cover.alt}<span className="block text-neutral-600">{d.cover.credit}</span></p>
                <button type="button" className={small} onClick={() => setCovering(true)}>Đổi hoặc sửa</button>
                <button type="button" className={small} onClick={() => set("cover", null)}>Bỏ ảnh bìa</button>
              </div>
            ) : <button type="button" className="mt-1 min-h-14 w-full rounded-lg border border-dashed border-neutral-400 px-3 text-sm font-semibold hover:bg-neutral-50" onClick={() => setCovering(true)}>Chọn ảnh bìa: tải lên hoặc dùng lại ảnh đã có</button>}
        </section>
        <label className={label}>Tóm tắt (hiện ở danh sách bài){count(d.summary)}
          <textarea data-o="summary" className={area} rows={2} value={d.summary} onChange={(e) => set("summary", e.target.value)} />
        </label>
        <div className={label}>Hộp trả lời (câu trả lời ngắn cho câu hỏi chính của bài){count(inlineText(d.answer_box, d.facts))}
          <RichField label="Hộp trả lời" spot="answer_box" blocks={false} value={d.answer_box} onChange={(v) => set("answer_box", v)} facts={d.facts} lang={d.lang} disabled={locked || busy} tools={tools} onFact={addFact} />
          <p className="font-normal text-neutral-600">40–80 từ, trả lời thẳng câu hỏi chính và nêu tên chủ thể ngay câu đầu. Google và trợ lý AI hay trích nguyên đoạn này.</p>
        </div>

        <details data-o="facts" open={fresh || wasOff} className={`${box} scroll-mt-4`}>
          <summary className={fold}>Bảng dữ kiện<span className={`text-sm ${drifted > 0 ? "text-red-700" : "font-normal text-neutral-600"}`}>{d.facts.length} dòng{states && d.facts.length > 0 ? drifted > 0 ? ` · ${drifted} số lệch với trang` : manual > 0 ? ` · ${manual} dòng cần tự đối chiếu` : " · khớp số trên trang" : ""}</span></summary>
          <div className="pb-3">
          <p className="text-sm text-neutral-600">Mọi con số trong bài phải có ở đây. Người duyệt đối chiếu bảng này với số trên trang.</p>
          {states && d.facts.length > 0 && <p className="mt-2 text-sm font-semibold">{manual === 0 ? "Mọi dữ kiện đều đã so được với số trên trang." : `${manual} dữ kiện máy không so được với trang: người duyệt phải tự đối chiếu.`}</p>}
          {/* Bài gắn trận có hơn 20 dòng: cuộn trong khung để thân bài không bị đẩy xuống xa. */}
          <div className={d.facts.length > 8 ? "mt-2 max-h-96 overflow-y-auto overscroll-contain pr-2 pb-1" : ""}>
          {d.facts.map((f, i) => (
            <div key={i} className="mt-2 grid grid-cols-[1fr_7rem_auto] items-center gap-2 sm:grid-cols-[1fr_11rem_7.5rem_auto]">
              <input className={field} aria-label={`Nhãn dữ kiện ${i + 1}`} placeholder="Ví dụ: Điểm của Arsenal" value={f.label} onFocus={() => { held.current = f.label.trim(); }} onChange={(e) => relabel(i, e.target.value)} />
              <input className={field} aria-label={`Giá trị dữ kiện ${i + 1}`} placeholder="42" value={f.value} readOnly={Boolean(f.live)} onChange={(e) => rows("facts", d.facts, i, { value: e.target.value })} />
              {f.live && (() => {
                const now = liveList?.find((x) => x.live.ref === f.live!.ref);
                return <p className="text-xs text-neutral-600 max-sm:order-last max-sm:col-span-3 max-sm:-mt-1">Tự cập nhật{now ? `, trang đang là ${now.value} (${now.live.as_of})` : `, số lưu trong bài: ${f.live.as_of}`}</p>;
              })()}
              {states && !f.live && f.value.trim() && (() => {
                const s = states[i]!;
                return <p className={`text-xs max-sm:order-last max-sm:col-span-3 max-sm:-mt-1 ${s.state === "drift" || s.state === "off" ? "font-semibold text-red-700" : s.state === "match" || s.state === "part" ? "text-green-700" : "text-neutral-600"}`}>{s.state === "match" ? "✓ Khớp số trên trang" : s.state === "part" ? "✓ Số chính khớp, phần còn lại cần đọc lại" : s.state === "off" ? `Lệch: ${s.why}` : s.state === "drift" ? <>{`Lệch: trang đang là ${s.now}`} <button type="button" className="underline underline-offset-2" onClick={() => rows("facts", d.facts, i, { value: s.now })}>Dùng số này</button></> : "Tự nhập, cần đối chiếu"}</p>;
              })()}
              <button type="button" aria-label={`Bỏ dữ kiện ${i + 1}`} className={`${small} sm:col-start-4`} onClick={() => drop("facts", d.facts, i)}>Bỏ</button>
            </div>
          ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className={small} onClick={() => set("facts", [...d.facts, { label: "", value: "" }])}>Thêm dữ kiện</button>
            <button type="button" className={small} disabled={suggesting || (d.match_id === null && d.team_id === null)} title={d.match_id === null && d.team_id === null ? "Gắn bài với một đội hoặc một trận trước" : undefined} onClick={() => void suggest()}>{suggesting ? "Đang lấy số…" : "Gợi ý dữ kiện từ số liệu"}</button>
          </div>
          {liveQuery !== null && (
            <label className="mt-3 block text-sm font-semibold">Thêm số tự cập nhật
              <select className={field} value="" disabled={!liveList?.length} onChange={(e) => { const f = liveList?.find((x) => x.live.ref === e.target.value); if (f) addFact(f); }}>
                <option value="">{liveList === null ? "Đang lấy số của trang…" : liveList.length === 0 ? "Chưa lấy được số nào" : "Chọn một số"}</option>
                {liveList?.filter((f) => !d.facts.some((x) => x.live?.ref === f.live.ref || x.label.trim() === f.label)).map((f) => <option key={f.live.ref} value={f.live.ref}>{f.label}: {f.value} ({f.live.as_of})</option>)}
              </select>
              <span className="font-normal text-neutral-600">Chỉ có ở bài giải thích. Gắn số vào câu bằng dấu / thì câu, bảng và biểu đồ luôn hiện số mới nhất.{d.team_id === null ? " Gắn bài với một đội để có thêm số của đội." : ""}</span>
            </label>
          )}
          {hint && <p role="status" className="mt-2 text-sm text-neutral-600">{hint}</p>}
          </div>
        </details>

      </fieldset>

      <fieldset disabled={locked || busy} className="min-w-0 space-y-5">
        <section ref={body} data-o="sections" className="scroll-mt-4">
          <h3 className="font-semibold">Thân bài<span className="ml-2 text-sm font-normal text-neutral-600">{total} từ, đọc khoảng {Math.max(1, Math.round(total / 220))} phút</span></h3>
          <p className="text-sm text-neutral-600">Gõ <strong>/</strong> để chèn khối, con số hoặc liên kết. Dán cả bài từ Word hay Google Docs: mỗi tiêu đề thành một phần. Chữ gạch chân là chỗ cần sửa, bấm vào để sửa.</p>
          {cut && <p role="status" className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-neutral-900 p-2 text-sm"><span className="flex-1">Đã tách thành {cut.count} phần.</span><button type="button" className={small} onClick={() => { setD((old) => ({ ...old, ...cut.before })); setTurn((n) => n + 1); setCut(null); }}>Quay lại như trước</button><button type="button" className={small} onClick={() => setCut(null)}>Giữ</button></p>}
          {d.sections.map((s, i) => (
            <div key={`${turn}-${i}`} className="mt-3 space-y-2 rounded-xl border border-neutral-200 p-3">
              <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[8.5rem_1fr_auto]">
                <select className={field} aria-label={`Lớp của phần ${i + 1}`} value={s.layer} onChange={(e) => rows("sections", d.sections, i, { layer: e.target.value as Layer })}>
                  {Object.entries(LAYERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input className={`${field} font-semibold max-sm:order-last max-sm:col-span-2`} aria-label={`Tiêu đề phần ${i + 1}`} placeholder="Tiêu đề phần" value={s.heading} onChange={(e) => rows("sections", d.sections, i, { heading: e.target.value })} />
                <span className="flex gap-1">
                  {([-1, 1] as const).map((step) => <button key={step} type="button" className={small} disabled={!d.sections[i + step]} aria-label={`Đưa phần ${i + 1} ${step < 0 ? "lên" : "xuống"}`} onClick={() => { const next = [...d.sections]; [next[i], next[i + step]] = [next[i + step]!, next[i]!]; reorder(next); }}>{step < 0 ? "↑" : "↓"}</button>)}
                  <button type="button" className={small} onClick={() => reorder(d.sections.filter((_, j) => j !== i))}>Bỏ</button>
                </span>
              </div>
              <RichField label={`Nội dung phần ${i + 1}`} blocks value={s.text} onChange={(text) => setD((old) => ({ ...old, sections: old.sections.map((x, j) => (j === i ? { ...x, text } : x)) }))} facts={d.facts} lang={d.lang} disabled={locked || busy} tools={tools} pair={pair} onFact={addFact} onSplit={(parts) => onSplit(i, parts)} />
            </div>
          ))}
          <button type="button" className={`${small} mt-2`} onClick={() => set("sections", [...d.sections, { layer: "data", heading: "", text: "" }])}>Thêm phần</button>
        </section>

        <section data-o="faq" className="scroll-mt-4">
          <h3 className="font-semibold">Hỏi đáp</h3>
          {d.faq.map((f, i) => (
            <div key={i} className="mt-2 grid grid-cols-[1fr_auto] items-start gap-2 max-sm:border-b max-sm:border-neutral-200 max-sm:pb-2 sm:grid-cols-[2fr_3fr_auto]">
              <textarea rows={1} className={area} aria-label={`Câu hỏi ${i + 1}`} placeholder="Câu hỏi" value={f.q} onChange={(e) => rows("faq", d.faq, i, { q: e.target.value })} />
              <textarea rows={1} className={`${area} max-sm:order-last max-sm:col-span-2`} aria-label={`Trả lời ${i + 1}`} placeholder="Trả lời" value={f.a} onChange={(e) => rows("faq", d.faq, i, { a: e.target.value })} />
              <button type="button" className={small} onClick={() => drop("faq", d.faq, i)}>Bỏ</button>
            </div>
          ))}
          <button type="button" className={`${small} mt-2`} onClick={() => set("faq", [...d.faq, { q: "", a: "" }])}>Thêm hỏi đáp</button>
        </section>

        <label className={label}>Nguồn dẫn (mỗi dòng: Tên nguồn | https://…)
          <textarea data-o="sources" className={`${area} [overflow-wrap:anywhere]`} rows={3} value={d.sources} onChange={(e) => set("sources", e.target.value)} />
        </label>
        <section className="space-y-4">
          <h3 className="font-semibold">Trên công cụ tìm kiếm</h3>
        <label className={label}>Câu tìm kiếm chính (không hiện cho người đọc)
          <input data-o="focus" className={field} value={d.focus} placeholder={d.match_id !== null ? "Để trống: lấy tên hai đội của trận" : "Ví dụ: Radar Index là gì"} onChange={(e) => set("focus", e.target.value)} />
        </label>
        <label className={label}>Tiêu đề SEO{count(d.seo_title)}
          <input data-o="seo_title" className={field} value={d.seo_title} onChange={(e) => set("seo_title", e.target.value)} />
        </label>
        <label className={label}>Mô tả SEO{count(d.seo_description)}
          <textarea data-o="seo_description" className={area} rows={2} value={d.seo_description} onChange={(e) => set("seo_description", e.target.value)} />
        </label>
        <label className={label}>Đường dẫn
          <input data-o="slug" className={field} value={d.slug} onChange={(e) => set("slug", e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={d.noindex} onChange={(e) => set("noindex", e.target.checked)} />
          Không cho công cụ tìm kiếm lập chỉ mục bài này
        </label>
        </section>
      </fieldset>

      </div>
      <aside aria-label="Điểm, bộ kiểm và kho tri thức" className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:overscroll-contain">
      <ScoreCard score={score} />
      <Weave links={ideas.links} numbers={ideas.numbers} locked={locked || busy} apply={(idea) => setD((old) => applyIdea(old, idea))} />

      <section aria-live="polite" id="bo-kiem" className="scroll-mt-4 rounded-xl border border-neutral-200 p-3">
        <h3 className="font-semibold">Bộ kiểm trước khi đăng</h3>
        {report.errors.length === 0 ? <p className="mt-1 text-sm text-green-700">Không còn lỗi chặn. Bài gửi duyệt được.</p> : (
          <ul className="mt-1 space-y-1 text-sm text-red-700">{report.errors.map((e, i) => <Note key={i} where={e.where} message={e.message} />)}</ul>
        )}
        {report.warnings.length > 0 && <ul className="mt-2 space-y-1 text-sm text-neutral-600">{groupFindings(report.warnings).map((w) => <Note key={w.message} where={w.where} label={`Nhắc – ${w.where}`} message={w.message} />)}</ul>}
      </section>
      {/* Nằm ngoài phần bị khoá: người duyệt mở bài đang chờ duyệt vẫn tra và duyệt mục kho được. */}
      {searchKb && (
        <details className={box}>
          <summary className={fold}>Tra kho tri thức{related.length > 0 && <span className="text-sm font-normal text-neutral-600">{related.length} mục liên quan</span>}</summary>
          <div className="pb-3">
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
          </div>
        </details>
      )}
      </aside>
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-t border-neutral-200 bg-white px-1 py-3">
        {!locked && <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-neutral-900 px-3 font-semibold max-sm:text-sm sm:px-4 text-white disabled:opacity-50">{busy ? "Đang lưu…" : saveLabel}</button>}
        <button type="button" className="min-h-11 rounded-lg border border-neutral-300 px-3 font-semibold max-sm:text-sm sm:px-4 hover:bg-neutral-50" onClick={() => void openPreview()}>Xem trước</button>
        <button type="button" className="min-h-11 rounded-lg border border-neutral-300 px-3 font-semibold max-sm:text-sm sm:px-4" onClick={() => { if (!dirty || window.confirm("Còn phần chưa lưu. Rời đi? Bản đang gõ vẫn được giữ trên máy này.")) onClose(); }}>Về danh sách</button>
        <a href="#diem-bai" className="flex min-h-11 items-center text-sm tabular-nums underline-offset-4 hover:underline max-sm:order-last max-sm:min-h-8">Điểm&nbsp;<strong>{score.total}</strong>&nbsp;· SEO {score.seo} · AEO/GEO {score.aeo}</a>
        {report.errors.length > 0 && <a href="#bo-kiem" className="flex min-h-11 items-center text-sm font-semibold text-red-700 underline-offset-4 hover:underline max-sm:order-last max-sm:min-h-8">{report.errors.length} lỗi chặn</a>}
        {dirty && <span role="status" className="text-sm font-semibold">Có phần chưa lưu</span>}
      </div>
    </form>
  );
}

/** Một lời nhắc của bộ kiểm; biết ô nào thì bấm vào là tới đó. */
function Note({ where, label, message }: { where: string; label?: string; message: string }) {
  const field = fieldOfPlace(where);
  const text = <><strong>{label ?? where}:</strong> {message}</>;
  return <li className="[overflow-wrap:anywhere]">{field ? <button type="button" className="w-full py-1 text-left underline-offset-4 hover:underline" onClick={() => goTo(field)}>{text}</button> : text}</li>;
}
