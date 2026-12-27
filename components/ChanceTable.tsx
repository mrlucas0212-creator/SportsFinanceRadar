import { Bar } from "@/components/Threshold";
import { percent } from "@/lib/question-view";

/** Từng khả năng, Radar AI cạnh tần suất quá khứ. Mốc so luôn đi cùng con số, ở thẻ cũng như ở trang. */
export function ChanceTable({ rows, head }: { rows: { key: string; name: string; p: number; base: number }[]; head: { what: string; own: string; base: string } }) {
  return (
    <table className="mt-3 w-full tabular-nums">
      <thead>
        <tr className="text-left text-sm text-neutral-600">
          <th scope="col" className="pb-1 font-normal">{head.what}</th>
          <th scope="col" className="w-20 pb-1 text-right font-normal">{head.own}</th>
          <th scope="col" className="w-28 pb-1 pl-3 text-right font-normal text-balance">{head.base}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.key} className="border-t border-neutral-200">
            <th scope="row" className="py-2.5 text-left font-normal">{c.name}<span className="mt-1.5 block"><Bar p={c.p} /></span></th>
            <td className="py-2.5 text-right align-top font-bold">{percent(c.p)}</td>
            <td className="py-2.5 pl-3 text-right align-top text-neutral-600">{percent(c.base)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
