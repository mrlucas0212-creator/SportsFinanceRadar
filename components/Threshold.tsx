import Link from "@/components/Link";
import { LocalTime } from "@/components/LocalTime";
import type { Locale } from "@/lib/i18n";
import { getFedQuestions } from "@/lib/fed-questions";
import { FED_ANCHOR, FED_INDICATOR } from "@/lib/fed-view";
import { financePath, formatValue, withUnit, type Indicator } from "@/lib/indicator-view";
import type { IndicatorData } from "@/lib/indicators";
import { methodPath } from "@/lib/method-text";
import { percent, QUESTION_TEXT } from "@/lib/question-view";
import { FINANCE_LEDGER_URL } from "@/lib/site";
import { getThresholdQuestions } from "@/lib/threshold-questions";
import { likelyRange, placeOf, THRESHOLD_ANCHOR, THRESHOLD_INDICATORS, THRESHOLD_TEXT, type Mark } from "@/lib/threshold-view";

export const Kicker = () => <p className="flex items-center gap-2 text-sm font-bold uppercase text-accent"><span aria-hidden="true" className="size-2 rounded-sm bg-accent" />Radar AI</p>;
/** Đổi bao nhiêu điểm phần trăm từ lúc khoá, tính trên số đã làm tròn như người đọc thấy. */
const shift = (m: Mark) => Math.round(m.now * 100) - Math.round(m.first * 100);
export const Bar = ({ p }: { p: number }) => (
  <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-neutral-200"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(p * 100)}%` }} /></span>
);

/** Khối câu hỏi trên trang chỉ số: thang mốc, mức hiện tại chen đúng chỗ, luật chốt và các câu đã chấm. */
export async function ThresholdSection({ data, locale }: { data: Pick<IndicatorData, "indicator" | "points">; locale: Locale }) {
  const { indicator: i, points } = data;
  const { open, closed } = await getThresholdQuestions(i.slug_en);
  if (!open && closed.length === 0) return null;
  const text = THRESHOLD_TEXT[locale];
  const fed = open ? (await getFedQuestions()).open : null;
  const last = points.at(-1)!;
  const spot = open ? placeOf(open.marks, last.value) : 0;
  const here = (
    <li key="now" className="flex items-center gap-3 py-2 text-sm font-semibold text-neutral-600">
      <span className="shrink-0">{text.now(withUnit(last.value, i, locale), last.period)}</span><span aria-hidden="true" className="h-px flex-1 bg-neutral-400" />
    </li>
  );
  return (
    <section id={THRESHOLD_ANCHOR} aria-labelledby={`${THRESHOLD_ANCHOR}-h`} className="mt-12 scroll-mt-24 rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-6">
      <Kicker />
      <h2 id={`${THRESHOLD_ANCHOR}-h`} className="mt-1 text-xl font-bold">{open ? open.title[locale] : text.past}</h2>
      {open && (
        <>
          <p className="mt-2 text-lg">{text.lead(likelyRange(open.marks), open.closes_on)}</p>
          <ul className="mt-4">
            {open.marks.map((m, k) => {
              const moved = shift(m);
              return [
                k === spot && here,
                <li key={m.threshold} className="grid grid-cols-[7.5rem_1fr_5.5rem] items-center gap-3 border-t border-neutral-200 py-2 first:border-t-0">
                  <span className="tabular-nums">{text.above(m.threshold)}</span>
                  <Bar p={m.now} />
                  <span className="flex items-baseline justify-end gap-2 tabular-nums">
                    {moved !== 0 && <span role="img" aria-label={text.since(moved, m.first)} title={text.since(moved, m.first)} className="text-xs text-neutral-600">{text.moved(moved)}</span>}
                    <span className="w-11 text-right font-bold">{percent(m.now)}</span>
                  </span>
                </li>,
              ];
            })}
            {spot === open.marks.length && here}
          </ul>
          <p className="mt-3 text-sm text-neutral-600">{text.locked} <LocalTime iso={open.locked_at} locale={locale} />. {text.updated(open.period)}. {open.marks.some((m) => shift(m) !== 0) && `${text.small} `}{text.scored}</p>
          {open && fed && fed.meets_on > open.period && fed.meets_on < open.closes_on && (
            <p className="mt-3">{text.fed(fed.meets_on)} <Link href={`${financePath(locale, FED_INDICATOR)}#${FED_ANCHOR}`} className="underline">{text.fedLink}</Link></p>
          )}
          <p className="mt-3">{text.meaning} <strong>{text.advice}</strong></p>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{text.rule}</summary>
            <p className="text-neutral-700">{open.rule[locale]}</p>
          </details>
        </>
      )}
      {open && <h3 className="mt-4 font-bold">{text.past}</h3>}
      {closed.length === 0 && open && <p className="mt-1 text-neutral-600">{text.none(open.closes_on)}</p>}
      {closed.length > 0 && (
        <>
          <ul className="mt-2">
            {closed.map((q) => (
              <li key={q.id} className="border-t border-neutral-200 py-2">
                <span className="block font-semibold">{q.title[locale]}</span>
                <span className="block text-sm text-neutral-600 tabular-nums">{text.result(withUnit(q.value, i, locale), q.period)} · {text.score(formatValue(q.brier, 3, locale), formatValue(q.base, 3, locale))}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-neutral-600">{text.scoreNote}</p>
        </>
      )}
      <p className="mt-3 text-sm"><Link href={methodPath(locale)} className="underline">{QUESTION_TEXT[locale].method}</Link> · <a href={FINANCE_LEDGER_URL} rel="noreferrer" className="underline">{text.ledger}</a></p>
    </section>
  );
}

/** Thẻ gọn dẫn tới khối trên, cho trang danh sách tài chính và trang dự báo. */
export async function ThresholdCard({ indicator, locale }: { indicator: Pick<Indicator, "slug_vi" | "slug_en">; locale: Locale }) {
  const { open } = await getThresholdQuestions(indicator.slug_en);
  if (!open) return null;
  const text = THRESHOLD_TEXT[locale];
  const range = likelyRange(open.marks);
  // Các mốc giữa thang mang nhiều thông tin nhất; hai đầu gần như chắc chắn.
  const middle = [...open.marks].sort((a, b) => Math.abs(a.now - 0.5) - Math.abs(b.now - 0.5)).slice(0, 3).sort((a, b) => b.threshold - a.threshold);
  return (
    <Link href={`${financePath(locale, indicator)}#${THRESHOLD_ANCHOR}`} className="block h-full rounded-2xl border border-neutral-200 bg-white p-4 hover:border-neutral-900">
      <Kicker />
      <h3 className="mt-2 font-bold">{open.title[locale]}</h3>
      <p className="mt-1 text-sm text-neutral-600">{text.lead(range, open.closes_on)}</p>
      <ul className="mt-3 space-y-3">
        {middle.map((m) => (
          <li key={m.threshold}>
            <span className="mb-1 flex justify-between gap-3 tabular-nums"><span>{text.above(m.threshold)}</span><span className="font-bold">{percent(m.now)}</span></span>
            <Bar p={m.now} />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm font-semibold underline">{text.open}</p>
    </Link>
  );
}

export const hasOpenThreshold = async () => (await Promise.all(THRESHOLD_INDICATORS.map((i) => getThresholdQuestions(i.slug_en)))).some((q) => q.open);
