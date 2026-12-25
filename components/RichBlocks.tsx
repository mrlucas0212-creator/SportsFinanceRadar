import Link from "@/components/Link";
import { LineChart } from "@/components/LineChart";
import { ChartView, Inline, NoteView, PageView, PhotoView, QuoteView, TableView, type FactRow } from "@/components/Rich";
import { VideoView } from "@/components/VideoView";
import type { Locale } from "@/lib/i18n";
import { financePath, formatPeriod, withUnit } from "@/lib/indicator-view";
import { getIndicators } from "@/lib/indicators";
import { parseBlock } from "@/lib/rich";

const TEXT = {
  vi: { help: "Dùng phím mũi tên trái phải để xem từng kỳ.", now: "Số mới nhất", live: "Biểu đồ tự cập nhật khi nguồn công bố số mới.", source: "Nguồn", open: "Mở trang chỉ số" },
  en: { help: "Use the left and right arrow keys to read each period.", now: "Latest", live: "This chart updates when the source publishes new figures.", source: "Source", open: "Open the indicator page" },
} as const;

/** Chỉ số tài chính trong bài: cùng chuỗi, cùng cách vẽ với trang chỉ số. Chỉ số đã bỏ thì hình không hiện. */
async function IndicatorFigure({ slug, locale }: { slug: string; locale: Locale }) {
  const found = (await getIndicators()).find((x) => x.indicator.slug_en === slug);
  if (!found || found.points.length < 2) return null;
  const { indicator: i, points, derived } = found, text = TEXT[locale], name = locale === "vi" ? i.name_vi : i.name_en, last = points.at(-1)!;
  return (
    <figure className="mt-6 rounded-xl border border-neutral-200 p-4">
      <figcaption><span className="font-semibold">{name}</span><span className="mt-1 block text-sm text-neutral-700">{text.now} ({formatPeriod(last.period, i.frequency, locale)}): <strong className="tabular-nums">{withUnit(last.value, i, locale)}</strong></span></figcaption>
      <LineChart points={points} indicator={{ unit: i.unit, decimals: i.decimals, frequency: i.frequency }} locale={locale} label={name} help={text.help} />
      <p className="mt-3 text-sm text-neutral-600">{text.source}: {(derived?.sources ?? [i.source]).map((s) => s.name).join(", ")}. {text.live} <Link href={financePath(locale, i)} className="font-semibold underline">{text.open}</Link></p>
    </figure>
  );
}

/** Các đoạn, danh sách và hình của một phần bài. */
export function RichBlocks({ paragraphs, facts, locale }: { paragraphs: string[]; facts: readonly FactRow[]; locale: Locale }) {
  const base = process.env.SUPABASE_URL ?? "";
  return paragraphs.map((p, i) => {
    const b = parseBlock(p);
    if (b.type === "broken") return null;
    if (b.type === "p") return <p key={i} className="mt-4 text-lg leading-relaxed"><Inline runs={b.runs} facts={facts} /></p>;
    if (b.type === "h3") return <h3 key={i} className="mt-6 text-xl font-semibold"><Inline runs={b.runs} facts={facts} /></h3>;
    if (b.type === "note") return <NoteView key={i} tone={b.tone} runs={b.runs} facts={facts} locale={locale} />;
    if (b.type !== "figure") {
      const List = b.type;
      return <List key={i} className={`mt-4 space-y-2 pl-6 text-lg leading-relaxed ${b.type === "ul" ? "list-disc" : "list-decimal"}`}>{b.items.map((runs, j) => <li key={j}><Inline runs={runs} facts={facts} /></li>)}</List>;
    }
    const f = b.figure;
    switch (f.kind) {
      case "chart": return <ChartView key={i} figure={f} facts={facts} locale={locale} />;
      case "indicator": return <IndicatorFigure key={i} slug={f.slug} locale={locale} />;
      case "quote": return <QuoteView key={i} figure={f} locale={locale} />;
      case "video": return <VideoView key={i} figure={f} locale={locale} />;
      case "page": return <PageView key={i} figure={f} locale={locale} />;
      case "table": return <TableView key={i} figure={f} facts={facts} />;
      case "image": return base ? <PhotoView key={i} figure={f} base={base} locale={locale} /> : null;
    }
  });
}
