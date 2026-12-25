import Link from "next/link";
import { chartRows, imageUrl, parseInline, RIGHTS, runText, type ChartFigure, type ImageFigure, type Run } from "@/lib/rich";
import type { Locale } from "@/lib/i18n";

/** Vẽ thân bài có định dạng (`lib/rich.ts`) thành phần tử React. Không có HTML tự do: chỉ những dạng dưới đây mới ra được trang. */
export type FactRow = { label: string; value: string };
const LINK = "font-semibold text-accent underline decoration-1 underline-offset-4 hover:decoration-2";

export function Inline({ runs, facts }: { runs: Run[]; facts: readonly FactRow[] }) {
  return runs.map((r, i) => {
    let node: React.ReactNode = r.fact ? <span className="tabular-nums">{runText(r, facts)}</span> : r.text;
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong>{node}</strong>;
    if (r.href) node = r.href.startsWith("/") ? <Link href={r.href} className={LINK}>{node}</Link> : <a href={r.href} rel="noopener" className={LINK}>{node}</a>;
    return <span key={i}>{node}</span>;
  });
}
export const InlineText = ({ text, facts }: { text: string; facts: readonly FactRow[] }) => <Inline runs={parseInline(text)} facts={facts} />;

const TEXT = {
  vi: { facts: "Vẽ từ bảng số liệu chính của bài.", photo: "Ảnh" },
  en: { facts: "Drawn from the key figures of this article.", photo: "Photo" },
} as const;

/** Biểu đồ cột ngang từ các dòng dữ kiện của bài. Con số là chữ thật nên trình đọc màn hình và máy tìm kiếm đều đọc được. */
export function ChartView({ figure, facts, locale }: { figure: ChartFigure; facts: readonly FactRow[]; locale: Locale }) {
  const drawn = chartRows(figure.facts, facts, locale);
  if ("problem" in drawn) return null;
  return (
    <figure className="mt-6 rounded-xl border border-neutral-200 p-4">
      <figcaption className="font-semibold">{figure.title}</figcaption>
      <dl className="mt-3 space-y-3">
        {drawn.rows.map((r) => (
          <div key={r.label}>
            <div className="flex items-baseline justify-between gap-3"><dt className="min-w-0 text-neutral-700">{r.label}</dt><dd className="shrink-0 font-semibold tabular-nums">{r.value}</dd></div>
            <div aria-hidden="true" className="mt-1 h-2"><div className="h-full rounded-r bg-accent" style={{ width: `${Math.max(r.share * 100, r.share > 0 ? 0.5 : 0)}%` }} /></div>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-neutral-600">{TEXT[locale].facts}</p>
    </figure>
  );
}

export function PhotoView({ figure: f, base, locale }: { figure: ImageFigure; base: string; locale: Locale }) {
  const text = TEXT[locale], large = f.file.includes("-1600."), name = RIGHTS[f.rights][locale], right = name.charAt(0).toLowerCase() + name.slice(1);
  return (
    <figure className="mt-6">
      {/* Ảnh đã nén và có sẵn hai cỡ lúc tải lên, không qua bộ tối ưu ảnh của máy chủ. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl(base, f.file)} srcSet={large ? `${imageUrl(base, f.file, 800)} 800w, ${imageUrl(base, f.file)} ${f.w}w` : undefined} sizes="(min-width: 42rem) 42rem, 100vw" alt={f.alt} width={f.w} height={f.h} loading="lazy" decoding="async" className="h-auto w-full rounded-xl" />
      <figcaption className="mt-2 text-sm text-neutral-600">
        {f.caption && <span className="text-neutral-900">{f.caption} </span>}
        {text.photo}: {f.credit}{f.rights !== "own" && <>, {f.source ? <a href={f.source} rel="noopener license" className="underline">{right}</a> : right}</>}.
      </figcaption>
    </figure>
  );
}
