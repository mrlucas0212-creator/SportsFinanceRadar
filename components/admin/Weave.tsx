"use client";

import type { Idea } from "@/lib/admin/weave";

/** Gợi ý nối bài với trang: chỗ nên gắn liên kết và con số nên gắn với bảng dữ kiện. Bấm từng cái; không gì tự chèn. */
export function Weave({ links, numbers, locked, apply }: { links: Idea[]; numbers: Idea[]; locked: boolean; apply: (idea: Idea) => void }) {
  const list = (title: string, note: string, ideas: Idea[]) => ideas.length > 0 && (
    <>
      <h4 className="mt-2 text-sm font-semibold">{title}</h4>
      <p className="text-sm text-neutral-600">{note}</p>
      <ul className="mt-1 divide-y divide-neutral-200">
        {ideas.map((i) => {
          const at = i.around.indexOf(i.found);
          return (
            <li key={i.id} className="flex items-center gap-2 py-2 text-sm">
              <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">{i.around.slice(0, at)}<mark className="rounded bg-neutral-200 px-0.5 font-semibold text-inherit">{i.found}</mark>{i.around.slice(at + i.found.length)}<span className="block text-neutral-600">Phần {i.section + 1} → {i.what}</span></p>
              <button type="button" disabled={locked} aria-label={`Gắn "${i.found}" với ${i.what}`} className="min-h-11 shrink-0 rounded-lg border border-neutral-300 px-3 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50 sm:min-h-9" onClick={() => apply(i)}>Gắn</button>
            </li>
          );
        })}
      </ul>
    </>
  );
  return (
    <section aria-label="Nối trong bài" className="rounded-xl border border-neutral-200 p-3">
      <h3 className="font-semibold">Nối trong bài</h3>
      {links.length + numbers.length === 0 && <p className="mt-1 text-sm text-neutral-600">Chưa có gì để gợi ý. Khi bài nhắc tới một đội, thuật ngữ hay một số trong bảng dữ kiện, chỗ đó hiện ở đây.</p>}
      {list("Liên kết nội bộ", "Bài đã nhắc tới các trang này nhưng chưa dẫn tới.", links)}
      {list("Con số gõ tay", "Gắn rồi thì sửa bảng dữ kiện một chỗ, câu này đổi theo. Xem câu có đúng nói về dữ kiện đó không.", numbers)}
    </section>
  );
}
