"use client";

import { useState, type ReactNode } from "react";
import type { DeskItem, Idea, RecapIdea, Task } from "@/lib/admin/desk";
import { vnMoment } from "@/lib/admin/time";

const small = "min-h-11 rounded-lg border border-neutral-300 px-3 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50";

/** Trang đầu của quản trị: việc cần làm trước, danh sách bài sau. Nhóm trống thì không hiện. */
export function Desk({ audit, tasks, items, ideas, recaps, busy, canWrite, onOpen, onWrite, onRecap, children }: { /** Lượt máy chủ kiểm bài đang đăng gần nhất. */ audit: { at: string; articles: number; matched: number; manual: number } | null; /** Danh sách bài: máy tính nằm dưới Việc cần làm, điện thoại nằm cuối. */ children: ReactNode; tasks: Task[]; items: readonly DeskItem[]; ideas: Idea[]; recaps: RecapIdea[]; busy: boolean; canWrite: boolean; onOpen: (id: number) => void; onWrite: (idea: Idea) => void; onRecap: (idea: RecapIdea) => void }) {
  const [all, setAll] = useState<ReadonlySet<string>>(new Set());
  const title = (id: number) => items.find((x) => x.id === id)?.title ?? `Bài ${id}`;
  const notes = (t: Task, id: number) => {
    const list = t.notes?.get(id) ?? [];
    return list.length === 0 ? null : <ul className="mb-2 list-disc pl-5 text-sm [overflow-wrap:anywhere]">{list.slice(0, 4).map((n, i) => <li key={i}>{n}</li>)}{list.length > 4 && <li>Và {list.length - 4} chỗ nữa, xem trong bài.</li>}</ul>;
  };
  return (
    <div className="mt-5 grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:grid-rows-[auto_1fr]">
      <section aria-labelledby="viec-can-lam" className="min-w-0">
        <h2 id="viec-can-lam" className="font-display text-xl font-semibold">Việc cần làm</h2>
        {audit && audit.articles > 0 && <p className="mt-1 text-sm text-neutral-600">Máy kiểm lại {audit.articles} bài đang đăng lúc {vnMoment(audit.at)}: {audit.matched} dữ kiện khớp số trên trang{audit.manual > 0 && `, ${audit.manual} dữ kiện máy không tự so được`}. Kiểm lại sau mỗi lần cập nhật số liệu.</p>}
        {tasks.length === 0 ? <p className="mt-2 text-neutral-600">Không có việc nào đang chờ.</p> : (
          <ul className="mt-3 space-y-3">
            {tasks.map((t) => {
              const shown = all.has(t.key) ? t.ids : t.ids.slice(0, 4);
              return (
                <li key={t.key} className={`rounded-xl border p-3 ${t.urgent ? "border-red-700" : "border-neutral-200"}`}>
                  <h3 className={`font-semibold ${t.urgent ? "text-red-700" : ""}`}>{t.urgent && "Gấp: "}{t.title} <span className="font-normal">({t.ids.length})</span></h3>
                  <p className="text-sm text-neutral-600">{t.why}</p>
                  <ul className="mt-1">{shown.map((id) => <li key={id}><button type="button" disabled={busy} className="min-h-11 w-full text-left text-sm font-semibold underline [overflow-wrap:anywhere]" onClick={() => onOpen(id)}>{title(id)}</button>{notes(t, id)}</li>)}</ul>
                  {shown.length < t.ids.length && <button type="button" className={small} onClick={() => setAll(new Set([...all, t.key]))}>Xem cả {t.ids.length} bài</button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {canWrite && (
        <div className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {recaps.length > 0 && (
          <section aria-labelledby="tran-vua-xong">
            <h2 id="tran-vua-xong" className="font-display text-xl font-semibold">Trận vừa xong</h2>
            <p className="mt-1 text-sm text-neutral-600">Trận đã có bài nhận định, hoặc kết quả bất ngờ, mà chưa có bài sau trận. Trúng hay trượt đều nên viết: người đọc tin trang vì trang tự chấm mình.</p>
            <Rows list={recaps} busy={busy} label="Soạn bài sau trận" onWrite={onRecap} note={(x) => (x.promised ? "Đã đăng nhận định" : "Kết quả bất ngờ")} />
          </section>
        )}
        <section aria-labelledby="tran-dang-viet">
          <h2 id="tran-dang-viet" className="font-display text-xl font-semibold">Trận đáng viết</h2>
          <p className="mt-1 text-sm text-neutral-600">Trận sắp đá đã có dự đoán khoá mà chưa có bài nhận định. Bấm Soạn bài là có sẵn liên kết, giờ đá, bảng dữ kiện và nguồn; phần nhận định do người viết.</p>
          {ideas.length === 0 ? <p className="mt-2 text-neutral-600">Chưa có trận nào. Dự đoán được khoá khoảng hai ngày trước giờ đá.</p> : (
            <Rows list={ideas} busy={busy} label="Soạn bài" onWrite={onWrite} />
          )}
        </section>
        </div>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Rows<T extends Idea>({ list, busy, label, onWrite, note }: { list: readonly T[]; busy: boolean; label: string; onWrite: (x: T) => void; note?: (x: T) => string }) {
  const [all, setAll] = useState(false);
  return (
    <>
    <ul className="mt-3 divide-y divide-neutral-200 rounded-xl border border-neutral-200">
      {(all ? list : list.slice(0, 3)).map((x) => (
        <li key={x.match.id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{x.match.home} – {x.match.away}</p>
            {note && <p className="text-xs font-semibold text-neutral-600">{note(x)}</p>}
            <p className="text-sm text-neutral-600">{vnMoment(x.match.kickoff_at)}. {x.reason}</p>
          </div>
          <button type="button" className={`${small} shrink-0`} disabled={busy} aria-label={`${label} ${x.match.home} – ${x.match.away}`} onClick={() => onWrite(x)}>Soạn bài</button>
        </li>
      ))}
    </ul>
    {!all && list.length > 3 && <button type="button" className={`${small} mt-2`} onClick={() => setAll(true)}>Xem cả {list.length} trận</button>}
    </>
  );
}
