"use client";

import { useState } from "react";
import { Changes } from "@/components/admin/Changes";
import { EDIT_KINDS, type Draft, type EditKind } from "@/lib/admin/article";
import { diffDraft, editKinds } from "@/lib/admin/compare";

type Props = { live: Draft; saved: Draft; hasSaved: boolean; kickedOff: boolean; dirty: boolean; busy: boolean; /** Vì sao chưa đưa lên web được; null là được. */ stop: string | null; onApply: (kind: EditKind, note: string) => void; onDiscard: () => void };

/** Khung trên cùng khi sửa bài đang đăng: người đọc đang thấy gì, đã đổi những gì, và cách đưa bản sửa lên web. */
export function LiveEdit({ live, saved, hasSaved, kickedOff, dirty, busy, stop, onApply, onDiscard }: Props) {
  const allowed = editKinds(live, saved, kickedOff);
  const [picked, setPicked] = useState<EditKind | null>(null);
  const [note, setNote] = useState("");
  const kind = picked !== null && allowed.includes(picked) ? picked : allowed.length === 1 ? allowed[0]! : null;
  const changes = diffDraft(live, saved);
  const short = kind === "correction" && note.trim().length < 15;
  return (
    <section aria-labelledby="ban-sua" className="mb-4 rounded-xl border-2 border-neutral-900 p-4">
      <h2 id="ban-sua" className="font-display text-lg font-semibold">Bản sửa của bài đang đăng</h2>
      <p className="mt-1 text-sm">Người đọc vẫn thấy bản cũ. Lưu bản sửa bao nhiêu lần cũng được; bài trên web chỉ đổi khi bấm Đưa bản sửa lên web.</p>
      {kickedOff && live.kind === "preview" && <p className="mt-2 text-sm font-semibold">Trận đã bắt đầu, nên mọi thay đổi ở bài nhận định được ghi thành đính chính công khai.</p>}
      {hasSaved && (
        <>
          <h3 className="mt-4 font-semibold">Đã đổi {changes.length} chỗ</h3>
          <div className="mt-2 max-h-80 overflow-y-auto"><Changes list={changes} empty="Bản sửa đã lưu giống hệt bài trên web." /></div>
          <fieldset className="mt-4" disabled={busy || stop !== null || dirty || changes.length === 0}>
            <legend className="font-semibold">Đây là loại sửa nào?</legend>
            {(Object.keys(EDIT_KINDS) as EditKind[]).map((k) => (
              <label key={k} className={`flex min-h-11 items-start gap-2 py-1 text-sm ${allowed.includes(k) ? "" : "text-neutral-600"}`}>
                <input type="radio" name="loai-sua" className="mt-1" checked={kind === k} disabled={!allowed.includes(k)} onChange={() => setPicked(k)} />
                <span><strong>{EDIT_KINDS[k].label}.</strong> {EDIT_KINDS[k].hint}{!allowed.includes(k) && (kickedOff && live.kind === "preview" ? " Không chọn được vì trận đã bắt đầu." : " Không chọn được vì bảng dữ kiện đã đổi.")}</span>
              </label>
            ))}
            <label className="mt-2 block text-sm font-semibold">{kind === "correction" ? "Lời đính chính (người đọc thấy nguyên văn dòng này)" : "Ghi chú nội bộ (không bắt buộc)"}
              <textarea rows={2} className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base" placeholder={kind === "correction" ? "Ví dụ: Bản đầu ghi Everton có 19 điểm; số đúng là 18." : undefined} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="button" className="mt-3 min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-50" disabled={kind === null || short} onClick={() => onApply(kind!, note.trim())}>Đưa bản sửa lên web</button>
          </fieldset>
          {(stop ?? (dirty ? "Còn phần chưa lưu; lưu bản sửa trước." : short ? "Lời đính chính cần ít nhất 15 ký tự." : null)) && <p className="mt-2 text-sm text-red-700">{stop ?? (dirty ? "Còn phần chưa lưu; lưu bản sửa trước." : "Lời đính chính cần ít nhất 15 ký tự.")}</p>}
          <button type="button" className="mt-3 min-h-11 rounded-lg border border-neutral-300 px-4 text-sm font-semibold hover:bg-neutral-50" disabled={busy} onClick={() => { if (window.confirm("Bỏ bản sửa đang chờ? Bài trên web không đổi; bản sửa vẫn còn trong lịch sử.")) onDiscard(); }}>Bỏ bản sửa</button>
        </>
      )}
    </section>
  );
}
