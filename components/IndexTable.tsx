"use client";

import Link from "@/components/Link";
import { crest } from "@/components/Crest";

export type IndexTableRow = {
  id: number; name: string; short: string; /** null: đội ngoài năm giải, chưa có trang đội. */ href: string | null; crest?: string | null; code?: string | null;
  league: string; rating: number; low: number; high: number; estimate: boolean; change: string;
  /** Vị trí 0–100 của mức thấp, điểm Index, mức cao trên thang chung của bảng. */ at: [number, number, number];
};

/** Bảng Radar Index hơn trăm đội. Là phần giao diện để trang chỉ mang số liệu gọn, xem ghi chú ở `LeagueTables.tsx`. */
export function IndexTable({ rows, head, estimate, estimateLong, labelledBy }: {
  rows: IndexTableRow[]; head: { rank: string; team: string; league: string; index: string; change: string | null; range: string }; estimate: string; estimateLong: string; labelledBy: string;
}) {
  return (
    <table aria-labelledby={labelledBy} className="mt-3 w-full border-collapse text-left tabular-nums">
      <thead>
        <tr className="border-b border-neutral-300 text-sm text-neutral-600">
          <th scope="col" className="w-10 py-2 pr-2 font-semibold">{head.rank}</th>
          <th scope="col" className="py-2 pr-2 font-semibold">{head.team}</th>
          <th scope="col" className="hidden px-2 py-2 font-semibold md:table-cell">{head.league}</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">{head.index}</th>
          {head.change && <th scope="col" className="px-2 py-2 text-right font-semibold">{head.change}</th>}
          <th scope="col" className="py-2 pl-2 font-semibold sm:w-2/5">{head.range}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, k) => {
          const mark = <>{crest(r, "sm")}<span className="sm:hidden">{r.short}</span><span className="hidden sm:inline">{r.name}</span></>;
          return (
            <tr key={r.id} className="border-b border-neutral-200">
              <td className="py-2 pr-2">{k + 1}</td>
              <th scope="row" className="py-2 pr-2 font-semibold">
                {r.href ? <Link href={r.href} className="inline-flex items-center gap-1.5 hover:underline">{mark}</Link> : <span className="inline-flex items-center gap-1.5">{mark}</span>}
                <span className="block text-sm font-normal text-neutral-600 md:hidden">{r.league}</span>
                {r.estimate && <abbr title={estimateLong} className="ml-0 block text-sm font-normal text-neutral-600 no-underline sm:ml-2 sm:inline">{`(${estimate})`}</abbr>}
              </th>
              <td className="hidden px-2 py-2 text-neutral-600 md:table-cell">{r.league}</td>
              <td className="px-2 py-2 text-right font-bold">{r.rating}</td>
              {head.change && <td className="px-2 py-2 text-right">{r.change}</td>}
              <td className="py-2 pl-2">
                <span className="text-sm text-neutral-600 sm:whitespace-nowrap">{`${r.low}–${r.high}`}</span>
                {/* Dải bất định trên thang chung của cả bảng; con số đã có ngay bên cạnh nên hình này chỉ để so bằng mắt. */}
                <svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" className="mt-1 hidden h-2 w-full sm:block">
                  <line x1="0" x2="100" y1="3" y2="3" stroke="var(--c-200)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  <line x1={r.at[0]} x2={r.at[2]} y1="3" y2="3" stroke="var(--c-500)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  <line x1={r.at[1]} x2={r.at[1]} y1="0" y2="6" stroke="var(--c-ink)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                </svg>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
