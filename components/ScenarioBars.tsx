import type { ScenarioRow } from "@/lib/score-grid";

/** Các kịch bản của trận, mỗi dòng một thanh. Dùng chung cho trang trận và bài viết. */
export function ScenarioBars({ rows }: { rows: ScenarioRow[] }) {
  return (
    <dl className="mt-2 max-w-md space-y-2.5">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="flex items-baseline justify-between gap-3">
            <dt>{row.label}</dt>
            <dd className="font-semibold tabular-nums">{Math.round(row.p * 100)}%</dd>
          </div>
          <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-neutral-200"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(row.p * 100)}%` }} /></div>
        </div>
      ))}
    </dl>
  );
}
