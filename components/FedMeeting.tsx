import Link from "@/components/Link";
import { LocalTime } from "@/components/LocalTime";
import { ChanceTable } from "@/components/ChanceTable";
import { Kicker } from "@/components/Threshold";
import { getFedQuestions } from "@/lib/fed-questions";
import { BILL_INDICATOR, FED_ANCHOR, FED_INDICATOR, FED_TEXT, type Chance } from "@/lib/fed-view";
import type { Locale } from "@/lib/i18n";
import { getIndicators } from "@/lib/indicators";
import { financePath, formatValue } from "@/lib/indicator-view";
import { methodPath } from "@/lib/method-text";
import { QUESTION_TEXT } from "@/lib/question-view";
import { FED_LEDGER_URL } from "@/lib/site";

const Chances = ({ chances, locale }: { chances: Chance[]; locale: Locale }) => (
  <ChanceTable rows={chances.map((c) => ({ key: `${c.move}`, name: FED_TEXT[locale].move[`${c.move}`], p: c.p, base: c.base }))} head={FED_TEXT[locale]} />
);

/** Khối trên trang lãi suất Fed. */
export async function FedSection({ locale }: { locale: Locale }) {
  const { open, closed } = await getFedQuestions();
  if (!open && closed.length === 0) return null;
  const text = FED_TEXT[locale];
  const bill = open ? (await getIndicators()).find((x) => x.mode === "live" && x.indicator.slug_en === BILL_INDICATOR.slug_en)?.points.at(-1) : undefined;
  return (
    <section id={FED_ANCHOR} aria-labelledby={`${FED_ANCHOR}-h`} className="mt-12 scroll-mt-24 rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-6">
      <Kicker />
      <h2 id={`${FED_ANCHOR}-h`} className="mt-1 text-xl font-bold">{open ? open.title[locale] : text.past}</h2>
      {open && (
        <>
          <p className="mt-2 text-lg">{text.lead(open.chances)}</p>
          <p className="mt-1 text-neutral-600">{text.now(open.upper)}</p>
          <Chances chances={open.chances} locale={locale} />
          <p className="mt-3 text-sm text-neutral-600">{text.baseNote}</p>
          <p className="mt-3">{open.bill_yield === null ? text.limits : text.limitsYield(open.bill_yield)} <strong>{text.advice}</strong></p>
          <p className="mt-3 text-sm text-neutral-600">{text.locked} <LocalTime iso={open.locked_at} locale={locale} />. {text.once}</p>
          {bill && (
            <>
              <h3 className="mt-4 font-bold">{text.marketTitle}</h3>
              <p className="mt-1">{text.market(bill.value, bill.period, open.upper, open.bill_yield !== null)} <Link href={financePath(locale, BILL_INDICATOR)} className="underline">{text.marketLink}</Link></p>
            </>
          )}
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{text.rule}</summary>
            <p className="text-neutral-700">{open.rule[locale]}</p>
          </details>
          <h3 className="mt-4 font-bold">{text.past}</h3>
          {closed.length === 0 && <p className="mt-1 text-neutral-600">{text.none(open.meets_on)}</p>}
        </>
      )}
      {closed.length > 0 && (
        <>
          <ul className="mt-2">
            {closed.map((q) => (
              <li key={q.id} className="border-t border-neutral-200 py-2">
                <span className="block font-semibold">{q.title[locale]}</span>
                <span className="block text-sm text-neutral-600 tabular-nums">{text.result(q.move, q.upper)} · {text.score(formatValue(q.brier, 3, locale), formatValue(q.base, 3, locale))}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-neutral-600">{text.scoreNote}</p>
        </>
      )}
      <p className="mt-3 text-sm"><Link href={methodPath(locale)} className="underline">{QUESTION_TEXT[locale].method}</Link> · <a href={FED_LEDGER_URL} rel="noreferrer" className="underline">{text.ledger}</a></p>
    </section>
  );
}

/** Thẻ gọn dẫn tới khối trên. Không hiện mức lãi suất, vì câu ghi nguồn bắt buộc của Fed New York nằm ở trang chỉ số. */
export async function FedCard({ locale }: { locale: Locale }) {
  const { open } = await getFedQuestions();
  if (!open) return null;
  return (
    <Link href={`${financePath(locale, FED_INDICATOR)}#${FED_ANCHOR}`} className="block h-full rounded-2xl border border-neutral-200 bg-white p-4 hover:border-neutral-900">
      <Kicker />
      <h3 className="mt-2 font-bold">{open.title[locale]}</h3>
      <Chances chances={open.chances} locale={locale} />
      <p className="mt-2 text-sm text-neutral-600">{open.bill_yield === null ? FED_TEXT[locale].short : FED_TEXT[locale].shortYield}</p>
      <p className="mt-3 text-sm font-semibold underline">{FED_TEXT[locale].open}</p>
    </Link>
  );
}
