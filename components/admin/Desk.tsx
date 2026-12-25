"use client";

import { useState } from "react";
import type { DeskItem, Idea, Task } from "@/lib/admin/desk";
import { vnMoment } from "@/lib/admin/time";

const small = "min-h-11 rounded-lg border border-neutral-300 px-3 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50";

/** Trang đầu của quản trị: việc cần làm trước, danh sách bài sau. Nhóm trống thì không hiện. */
export function Desk({ tasks, items, ideas, busy, canWrite, onOpen, onWrite }: { tasks: Task[]; items: readonly DeskItem[]; ideas: Idea[]; busy: boolean; canWrite: boolean; onOpen: (id: number) => void; onWrite: (idea: Idea) => void }) {
  const [all, setAll] = useState<ReadonlySet<string>>(new Set());
  const title = (id: number) => items.find((x) => x.id === id)?.title ?? `Bài ${id}`;
  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
      <section aria-labelledby="viec-can-lam" className="min-w-0">
        <h2 id="viec-can-lam" className="font-display text-xl font-semibold">Việc cần làm</h2>
        {tasks.length === 0 ? <p className="mt-2 text-neutral-600">Không có việc nào đang chờ.</p> : (
          <ul className="mt-3 space-y-3">
            {tasks.map((t) => {
              const shown = all.has(t.key) ? t.ids : t.ids.slice(0, 4);
              return (
                <li key={t.key} className={`rounded-xl border p-3 ${t.urgent ? "border-red-700" : "border-neutral-200"}`}>
                  <h3 className={`font-semibold ${t.urgent ? "text-red-700" : ""}`}>{t.urgent && "Gấp: "}{t.title} <span className="font-normal">({t.ids.length})</span></h3>
                  <p className="text-sm text-neutral-600">{t.why}</p>
                  <ul className="mt-1">{shown.map((id) => <li key={id}><button type="button" disabled={busy} className="min-h-11 w-full text-left text-sm font-semibold underline [overflow-wrap:anywhere]" onClick={() => onOpen(id)}>{title(id)}</button></li>)}</ul>
                  {shown.length < t.ids.length && <button type="button" className={small} onClick={() => setAll(new Set([...all, t.key]))}>Xem cả {t.ids.length} bài</button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {canWrite && (
        <section aria-labelledby="tran-dang-viet" className="min-w-0">
          <h2 id="tran-dang-viet" className="font-display text-xl font-semibold">Trận đáng viết</h2>
          <p className="mt-1 text-sm text-neutral-600">Trận sắp đá đã có dự đoán khoá mà chưa có bài nhận định. Bấm Soạn bài là có sẵn liên kết, giờ đá, bảng dữ kiện và nguồn; phần nhận định do người viết.</p>
          {ideas.length === 0 ? <p className="mt-2 text-neutral-600">Chưa có trận nào. Dự đoán được khoá khoảng hai ngày trước giờ đá.</p> : (
            <ul className="mt-3 divide-y divide-neutral-200 rounded-xl border border-neutral-200">
              {ideas.map((x) => (
                <li key={x.match.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{x.match.home} – {x.match.away}</p>
                    <p className="text-sm text-neutral-600">{vnMoment(x.match.kickoff_at)}. {x.reason}</p>
                  </div>
                  <button type="button" className={`${small} shrink-0`} disabled={busy} aria-label={`Soạn bài ${x.match.home} – ${x.match.away}`} onClick={() => onWrite(x)}>Soạn bài</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
