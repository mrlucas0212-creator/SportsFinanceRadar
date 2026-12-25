import type { Change } from "@/lib/admin/compare";

/** Danh sách chỗ đổi giữa hai bản: cũ gạch ngang, mới in đậm; có chữ "Cũ", "Mới" để không chỉ dựa vào màu. */
export function Changes({ list, empty }: { list: Change[]; empty: string }) {
  if (list.length === 0) return <p className="text-sm text-neutral-600">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {list.map((c, i) => (
        <li key={i} className="rounded-lg border border-neutral-200 p-2 [overflow-wrap:anywhere]">
          <p className="font-semibold">{c.where}</p>
          {c.before && <p className="text-red-700">Cũ: <del>{c.before}</del></p>}
          {c.after ? <p className="text-green-700">Mới: <ins className="no-underline">{c.after}</ins></p> : <p className="text-neutral-600">Đã bỏ</p>}
        </li>
      ))}
    </ul>
  );
}
