"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FINANCE_TOPICS, internalOnly, KB_CONFIDENCE, KB_KIND, KB_STATUS, kbGaps, type KbAction, type KbHit } from "@/lib/kb-view";
import { LEAGUES } from "@/lib/leagues";
import { FEATURE_TOPICS } from "@/lib/team-features";

type Row = Omit<KbHit, "source_title" | "source_authors" | "source_year"> & { source: { title: string; authors: string | null; year: number | null; url: string | null; kind: string; licence_note: string } | null };
type Status = KbHit["status"];

const small = "min-h-11 rounded-lg border border-neutral-300 px-3 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50";
const chip = "min-h-11 rounded-full border border-neutral-300 px-4 text-sm font-semibold aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white";
/** Mọi chủ đề CMS có thể tự gợi ý: dữ kiện của đội, hai chủ đề của bài trận, chủ đề tài chính và tên các giải (mục điều lệ). */
const TOPICS = [...new Set([...Object.values(FEATURE_TOPICS).flat(), "Radar AI", "hoà", ...FINANCE_TOPICS.map(([, tag]) => tag), ...LEAGUES.map((l) => l.name.vi)])];
const NEXT: Record<KbAction, Status> = { review: "reviewed", publish: "published", unpublish: "reviewed", deprecate: "deprecated" };

/**
 * Hàng chờ duyệt kho tri thức: xem mọi mục theo trạng thái, xếp theo nguồn để mở nguồn một lần rồi đối chiếu cả loạt.
 * Duyệt và đăng vẫn đi qua hàm `kb_review`, nên quyền do cơ sở dữ liệu quyết định, không phải màn hình này.
 */
export function KbQueue({ db, lead }: { db: SupabaseClient; lead: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [only, setOnly] = useState<Status>("draft");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await db.from("kb_entries")
      .select("id,slug,lang,kind,title,body,tags,confidence,status,locator,source:kb_sources(title,authors,year,url,kind,licence_note)")
      .order("source_id").order("id").limit(1000);
    if (e) setError(e.message);
    else setRows((data ?? []) as unknown as Row[]);
  }, [db]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function act(row: Row, action: KbAction) {
    setBusy(row.id);
    setError("");
    const { error: e } = await db.rpc("kb_review", { p_id: row.id, p_action: action });
    setBusy(null);
    if (e) { setError(`Không làm được với mục "${row.title}": ${e.message}`); return; }
    setRows((old) => (old ?? []).map((x) => (x.id === row.id ? { ...x, status: NEXT[action] } : x)));
  }

  if (rows === null) return <p className="mt-6">{error ? <span role="alert" className="font-semibold text-red-700">{error}</span> : "Đang mở kho…"}</p>;
  const count = (s: Status) => rows.filter((x) => x.status === s).length;
  const shown = rows.filter((x) => x.status === only);
  const gaps = kbGaps(TOPICS, rows);
  return (
    <section className="mt-6" aria-labelledby="hang-cho-kho">
      <h2 id="hang-cho-kho" className="font-display text-xl font-semibold">Kho tri thức</h2>
      <p className="mt-1 text-sm text-neutral-600">Mục xếp theo nguồn: mở nguồn một lần rồi đối chiếu cả loạt. Mục nháp chỉ người viết thấy; mục đã đăng hiện ở trang Kiến thức.</p>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Lọc theo trạng thái">
        {(["draft", "reviewed", "published", "deprecated"] as const).map((s) => (
          <li key={s}><button aria-pressed={only === s} onClick={() => setOnly(s)} className={chip}>{KB_STATUS[s]} ({count(s)})</button></li>
        ))}
      </ul>
      {gaps.length > 0 && (
        <p className="mt-3 rounded-lg border border-neutral-300 px-3 py-2 text-sm"><strong>Chủ đề chưa có mục nào:</strong> {gaps.join(", ")}. Bài chạm tới các chủ đề này chưa được gợi ý gì.</p>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p>}
      {shown.length === 0 ? <p className="mt-4 text-neutral-600">Không có mục nào ở trạng thái này.</p> : (
        <ul className="mt-4 grid gap-3">
          {shown.map((row, i) => {
            const src = row.source, first = i === 0 || shown[i - 1]!.source?.title !== src?.title, closed = internalOnly(src?.licence_note ?? null);
            return (
              <li key={row.id} className="min-w-0">
                {first && src && (
                  <p className="mb-2 mt-3 text-sm font-semibold [overflow-wrap:anywhere]">
                    {src.url ? <a href={src.url} target="_blank" rel="noreferrer" className="underline">{src.title}</a> : src.title}
                    <span className="font-normal text-neutral-600">{[src.authors, src.year].filter(Boolean).length > 0 ? ` (${[src.authors, src.year].filter(Boolean).join(", ")})` : ""} · {src.licence_note}</span>
                  </p>
                )}
                <article className="rounded-lg border border-neutral-200 p-3 [overflow-wrap:anywhere]">
                  <p className="text-xs font-semibold text-neutral-600">{KB_KIND[row.kind]} · {KB_CONFIDENCE[row.confidence]} · {row.lang.toUpperCase()} · {row.tags.join(", ")}</p>
                  <h3 className="mt-1 font-semibold">{row.title}</h3>
                  <p className="mt-1 text-sm">{row.body}</p>
                  {row.locator && <p className="mt-2 text-sm text-neutral-600">Chỗ trong nguồn: {row.locator}</p>}
                  {closed && <p className="mt-1 text-sm font-semibold text-amber-800">Nguồn chỉ cho dùng phi thương mại: nên giữ mục này dùng nội bộ, không đăng công khai.</p>}
                  {lead && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {row.status === "draft" && <button type="button" className={small} disabled={busy === row.id} onClick={() => void act(row, "review")}>Duyệt: đã đối chiếu nguồn</button>}
                      {row.status === "reviewed" && !closed && <button type="button" className={small} disabled={busy === row.id} onClick={() => { if (window.confirm("Đăng mục này lên trang Kiến thức cho mọi người đọc?")) void act(row, "publish"); }}>Đăng công khai</button>}
                      {row.status === "published" && <button type="button" className={small} disabled={busy === row.id} onClick={() => void act(row, "unpublish")}>Gỡ khỏi trang công khai</button>}
                      {row.status !== "deprecated" && <button type="button" className={small} disabled={busy === row.id} onClick={() => { if (window.confirm("Đánh dấu mục này là lỗi thời? Mục sẽ không còn được gợi ý.")) void act(row, "deprecate"); }}>Đánh dấu lỗi thời</button>}
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
