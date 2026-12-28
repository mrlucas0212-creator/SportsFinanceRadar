import Link from "@/components/Link";
import { chartRows, imageUrl, inlineText, isNumberCell, parseInline, RIGHTS, runText, TONES, type ChartFigure, type ImageFigure, type PageFigure, type QuoteFigure, type Run, type TableFigure, type Tone } from "@/lib/rich";
import type { Locale } from "@/lib/i18n";

/** Vẽ thân bài có định dạng (`lib/rich.ts`) thành phần tử React. Không có HTML tự do: chỉ những dạng dưới đây mới ra được trang. */
export type FactRow = { label: string; value: string; live?: unknown };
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
  vi: { facts: "Vẽ từ bảng số liệu chính của bài.", photo: "Ảnh", said: "Nguồn", open: "Mở trang" },
  en: { facts: "Drawn from the key figures of this article.", photo: "Photo", said: "Source", open: "Open page" },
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

/** `first`: ảnh bìa, nằm trong màn hình đầu nên tải ngay. */
export function PhotoView({ figure: f, base, locale, first = false }: { figure: ImageFigure; base: string; locale: Locale; first?: boolean }) {
  const text = TEXT[locale], large = f.file.includes("-1600."), name = RIGHTS[f.rights][locale], right = name.charAt(0).toLowerCase() + name.slice(1);
  return (
    <figure className="mt-6">
      {/* Ảnh đã nén và có sẵn hai cỡ lúc tải lên, không qua bộ tối ưu ảnh của máy chủ. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl(base, f.file)} srcSet={large ? `${imageUrl(base, f.file, 800)} 800w, ${imageUrl(base, f.file)} ${f.w}w` : undefined} sizes="(min-width: 42rem) 42rem, 100vw" alt={f.alt} width={f.w} height={f.h} loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} decoding="async" className="h-auto w-full rounded-xl" />
      <figcaption className="mt-2 text-sm text-neutral-600">
        {f.caption && <span className="text-neutral-900">{f.caption} </span>}
        {text.photo}: {f.credit}{f.rights !== "own" && <>, {f.source ? <a href={f.source} rel="noopener license" className="underline">{right}</a> : right}</>}.
      </figcaption>
    </figure>
  );
}

/** Hộp ghi chú: nhãn là chữ thật nên không cần nhìn màu mới biết loại. */
export function NoteView({ tone, runs, facts, locale }: { tone: Tone; runs: Run[]; facts: readonly FactRow[]; locale: Locale }) {
  return (
    <aside className={`mt-6 border-l-4 py-1 pl-4 ${tone === "key" ? "border-accent" : "border-neutral-400"}`}>
      <p className="text-sm font-semibold text-neutral-600">{TONES[tone][locale]}</p>
      <p className="mt-1 text-lg leading-relaxed"><Inline runs={runs} facts={facts} /></p>
    </aside>
  );
}

export function QuoteView({ figure: f, locale }: { figure: QuoteFigure; locale: Locale }) {
  const [open, close] = locale === "vi" ? ["“", "”"] : ["‘", "’"];
  return (
    <figure className="mt-6 border-l-4 border-neutral-900 pl-4">
      <blockquote cite={f.source || undefined}><p className="font-display text-xl leading-relaxed">{open}{f.text}{close}</p></blockquote>
      <figcaption className="mt-2 text-sm text-neutral-600"><span className="font-semibold text-neutral-900">{f.who}</span>{f.source && <>. {TEXT[locale].said}: <a href={f.source} rel="noopener" className="underline">{host(f.source)}</a></>}</figcaption>
    </figure>
  );
}
const host = (url: string) => (url.startsWith("/") ? "Sports Finance Radar" : url.replace(/^https:\/\/(www\.)?/, "").split("/")[0]!);

/** Bảng thật, không phải ảnh: máy tìm kiếm trích được. Cột toàn số thì căn phải; rộng quá màn hình thì cuộn trong khung. */
export function TableView({ figure: f, facts }: { figure: TableFigure; facts: readonly FactRow[] }) {
  const right = f.head.map((_, i) => i > 0 && f.rows.every((r) => { const t = inlineText(r[i]!, facts); return t === "" || isNumberCell(t); }));
  const side = (i: number) => (right[i] ? "text-right tabular-nums" : "text-left");
  return (
    <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label={f.title}>
      <table className="w-full border-collapse">
        <caption className="pb-2 text-left font-semibold">{f.title}</caption>
        <thead><tr className="border-b-2 border-neutral-900">{f.head.map((h, i) => <th key={i} scope="col" className={`py-2 pr-3 align-bottom last:pr-0 ${side(i)}`}><InlineText text={h} facts={facts} /></th>)}</tr></thead>
        <tbody>{f.rows.map((r, j) => (
          <tr key={j} className="border-b border-neutral-200">{r.map((c, i) => i === 0
            ? <th key={i} scope="row" className="py-2 pr-3 text-left font-normal text-neutral-700"><InlineText text={c} facts={facts} /></th>
            : <td key={i} className={`py-2 pr-3 last:pr-0 ${side(i)}`}><InlineText text={c} facts={facts} /></td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function PageView({ figure: f, locale }: { figure: PageFigure; locale: Locale }) {
  return (
    <Link href={f.href} className="mt-6 flex items-center gap-4 rounded-xl border border-neutral-200 p-4 hover:border-neutral-900">
      <span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{f.title}</span>{f.note && <span className="mt-1 block text-neutral-700">{f.note}</span>}</span>
      <span className="shrink-0 font-semibold text-accent">{TEXT[locale].open} <span aria-hidden="true">→</span></span>
    </Link>
  );
}
