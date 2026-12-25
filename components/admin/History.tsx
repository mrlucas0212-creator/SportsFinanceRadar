"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Changes } from "@/components/admin/Changes";
import { fromRow, type Draft, type Row } from "@/lib/admin/article";
import { diffDraft } from "@/lib/admin/compare";
import { vnMoment } from "@/lib/admin/time";

type Revision = { id: number; saved_by: string; saved_at: string; snapshot: Row & { pending?: boolean } };

/** Lịch sử lưu của một bài: mỗi bản so với bản đang mở, và nạp lại vào biểu mẫu. Nạp lại không ghi gì cho tới khi bấm Lưu. */
export function History({ db, articleId, current, people, canRestore, onRestore }: { db: SupabaseClient; articleId: number; current: Draft; people: ReadonlyMap<string, string>; canRestore: boolean; onRestore: (draft: Draft) => void }) {
  const [rows, setRows] = useState<Revision[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    db.from("article_revisions").select("id,saved_by,saved_at,snapshot").eq("article_id", articleId).order("id", { ascending: false }).limit(30)
      .then(({ data, error }) => { if (on) { setFailed(Boolean(error)); setRows((data ?? []) as Revision[]); } });
    return () => { on = false; };
  }, [db, articleId]);
  if (rows === null) return <p className="text-sm">Đang mở lịch sử…</p>;
  if (failed) return <p role="alert" className="text-sm text-red-700">Không đọc được lịch sử. Thử lại sau.</p>;
  if (rows.length === 0) return <p className="text-sm text-neutral-600">Bài này chưa có lần lưu nào trong trang quản trị.</p>;
  return (
    <ul className="divide-y divide-neutral-200">
      {rows.map((r) => {
        const draft = { ...fromRow(r.snapshot), id: articleId };
        return (
          <li key={r.id} className="py-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" aria-expanded={open === r.id} className="min-h-11 flex-1 text-left font-semibold underline" onClick={() => setOpen(open === r.id ? null : r.id)}>{vnMoment(r.saved_at)} · {people.get(r.saved_by) ?? "Ban biên tập"}{r.snapshot.pending ? " · bản sửa" : ""}</button>
              {canRestore && <button type="button" className="min-h-11 rounded-lg border border-neutral-300 px-3 font-semibold hover:bg-neutral-50" onClick={() => onRestore(draft)}>Nạp lại bản này</button>}
            </div>
            {open === r.id && <div className="mt-1"><Changes list={diffDraft(draft, current)} empty="Giống hệt bản đang mở." /></div>}
          </li>
        );
      })}
    </ul>
  );
}
