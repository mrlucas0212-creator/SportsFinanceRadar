"use client";

import { grade, GROUPS, nextFixes, type Group, type Score } from "@/lib/admin/score";

const MARK = { pass: "✓", part: "!", miss: "✗" } as const;
const SAY = { pass: "Đạt", part: "Đạt một phần", miss: "Chưa đạt" } as const;
const points = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** Điểm chuẩn SEO và AEO/GEO của bài: tổng, ba nhóm, việc nên sửa trước, rồi từng mục. */
export function ScoreCard({ score }: { score: Score }) {
  const fixes = nextFixes(score);
  return (
    <section aria-labelledby="diem-bai" className="rounded-xl border border-neutral-200 p-3">
      <h3 id="diem-bai" className="font-semibold">Điểm chuẩn SEO và AEO/GEO</h3>
      <p className="mt-1"><span className="text-3xl font-bold tabular-nums">{score.total}</span><span className="text-neutral-600">/100 · {grade(score.total)}</span></p>
      {score.capped && <p className="mt-1 text-sm font-semibold text-red-700">Còn lỗi chặn đăng nên điểm dừng ở 40. Sửa hết lỗi chặn thì điểm thật hiện ra.</p>}
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {(Object.keys(GROUPS) as Group[]).map((g) => (
          <div key={g} className="rounded-lg border border-neutral-200 p-2">
            <dt className="text-sm text-neutral-600">{GROUPS[g].label}</dt>
            <dd className="text-xl font-bold tabular-nums">{score[g]}</dd>
          </div>
        ))}
      </dl>
      {fixes.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-semibold">Nên sửa trước</h4>
          <ol className="mt-1 space-y-1 text-sm">{fixes.slice(0, 3).map((c) => <li key={c.id}><strong className="tabular-nums">+{points(c.gain)}</strong> {c.fix}</li>)}</ol>
        </>
      )}
      <details className="mt-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Xem từng mục ({score.checks.length - fixes.length}/{score.checks.length} đạt)</summary>
        {(Object.keys(GROUPS) as Group[]).map((g) => (
          <div key={g} className="mb-3">
            <h4 className="text-sm font-semibold">{GROUPS[g].label}, chiếm {GROUPS[g].share * 100}% điểm tổng</h4>
            <ul className="mt-1 space-y-1 text-sm">
              {score.checks.filter((c) => c.group === g).map((c) => (
                <li key={c.id} className="flex gap-2">
                  <span role="img" aria-label={SAY[c.state]} className={c.state === "pass" ? "text-green-700" : c.state === "miss" ? "text-red-700" : "text-amber-800"}>{MARK[c.state]}</span>
                  <span className="min-w-0"><span className="font-semibold">{c.label}</span>{c.fix && <span className="text-neutral-600">: {c.fix}</span>}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </details>
      <p className="mt-2 text-sm text-neutral-600">Điểm đo bài đã đúng chuẩn chưa, không đo việc Google lập chỉ mục. Điểm không chặn đăng.</p>
    </section>
  );
}
