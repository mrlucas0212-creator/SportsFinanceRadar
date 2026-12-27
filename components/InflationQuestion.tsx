import { ChanceTable } from "@/components/ChanceTable";
import Link from "@/components/Link";
import { LocalTime } from "@/components/LocalTime";
import { Kicker } from "@/components/Threshold";
import type { Locale } from "@/lib/i18n";
import { financePath, formatValue } from "@/lib/indicator-view";
import { INFLATION_ANCHOR, INFLATION_INDICATOR, INFLATION_QUESTION_TEXT, type OpenInflation } from "@/lib/inflation-question";
import { getInflationQuestions } from "@/lib/inflation-questions";
import { methodPath } from "@/lib/method-text";
import { QUESTION_TEXT } from "@/lib/question-view";
import { INFLATION_LEDGER_URL } from "@/lib/site";

const Ways = ({ open, locale }: { open: OpenInflation; locale: Locale }) => (
  <ChanceTable rows={open.ways.map((w) => ({ key: w.way, name: INFLATION_QUESTION_TEXT[locale].way(w.way, open.latest), p: w.p, base: w.base }))} head={INFLATION_QUESTION_TEXT[locale]} />
);

/** Khối trên trang lạm phát Mỹ: con số Radar AI đã khoá, khác khối số học `NextInflation` ngay dưới. */
export async function InflationSection({ locale }: { locale: Locale }) {
  const { open, closed } = await getInflationQuestions();
  if (!open && closed.length === 0) return null;
  const text = INFLATION_QUESTION_TEXT[locale];
  return (
    <section id={INFLATION_ANCHOR} aria-labelledby={`${INFLATION_ANCHOR}-h`} className="mt-12 scroll-mt-24 rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-6">
      <Kicker />
      <h2 id={`${INFLATION_ANCHOR}-h`} className="mt-1 text-xl font-bold">{open ? open.title[locale] : text.past}</h2>
      {open && (
        <>
          <p className="mt-2 text-lg">{text.lead(open.ways)}</p>
          <p className="mt-1 text-neutral-600">{text.now(open.latest)}</p>
          <Ways open={open} locale={locale} />
          <p className="mt-3 text-sm text-neutral-600">{text.baseNote}</p>
          <p className="mt-3">{text.limits} <strong>{text.advice}</strong></p>
          <p className="mt-3 text-sm text-neutral-600">{text.locked} <LocalTime iso={open.locked_at} locale={locale} />. {text.release} <LocalTime iso={open.closes_at} locale={locale} />. {text.once}</p>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{text.levels}</summary>
            <ChanceTable rows={open.levels.map((l) => ({ key: `${l.level}`, name: text.atLeast(l.level), p: l.p, base: l.base }))} head={{ ...text, what: text.level }} />
          </details>
          <details>
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{text.rule}</summary>
            <p className="text-neutral-700">{open.rule[locale]}</p>
          </details>
          <h3 className="mt-4 font-bold">{text.past}</h3>
          {closed.length === 0 && <p className="mt-1 text-neutral-600">{text.none}</p>}
        </>
      )}
      {closed.length > 0 && (
        <>
          <ul className="mt-2">
            {closed.map((q) => (
              <li key={q.id} className="border-t border-neutral-200 py-2">
                <span className="block font-semibold">{q.title[locale]}</span>
                <span className="block text-sm text-neutral-600 tabular-nums">{text.result(q.value)} · {text.score(formatValue(q.brier, 3, locale), formatValue(q.base, 3, locale))}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-neutral-600">{text.scoreNote}</p>
        </>
      )}
      <p className="mt-3 text-sm"><Link href={methodPath(locale)} className="underline">{QUESTION_TEXT[locale].method}</Link> · <a href={INFLATION_LEDGER_URL} rel="noreferrer" className="underline">{text.ledger}</a></p>
    </section>
  );
}

/** Thẻ gọn dẫn tới khối trên. */
export async function InflationCard({ locale }: { locale: Locale }) {
  const { open } = await getInflationQuestions();
  if (!open) return null;
  const text = INFLATION_QUESTION_TEXT[locale];
  return (
    <Link href={`${financePath(locale, INFLATION_INDICATOR)}#${INFLATION_ANCHOR}`} className="block h-full rounded-2xl border border-neutral-200 bg-white p-4 hover:border-neutral-900">
      <Kicker />
      <h3 className="mt-2 font-bold">{open.title[locale]}</h3>
      <Ways open={open} locale={locale} />
      <p className="mt-2 text-sm text-neutral-600">{text.short}</p>
      <p className="mt-3 text-sm font-semibold underline">{text.open}</p>
    </Link>
  );
}
