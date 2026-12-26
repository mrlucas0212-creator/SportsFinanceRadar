import type { Locale } from "@/lib/i18n";
import { formatPeriod, formatValue, type Point } from "@/lib/indicator-view";
import { INFLATION_TEXT, nextInflation, signed } from "@/lib/inflation-view";

/** Khối "kỳ tới sẽ ra sao" trên trang lạm phát: số học, không phải dự báo, nên không mang nhãn Radar AI. */
export function NextInflation({ level, locale }: { level: Point[]; locale: Locale }) {
  const next = nextInflation(level);
  if (!next) return null;
  const text = INFLATION_TEXT[locale];
  const month = formatPeriod(next.period, "monthly", locale);
  return (
    <section aria-labelledby="ky-toi" className="mt-8">
      <h2 id="ky-toi" className="text-xl font-bold">{text.title(month)}</h2>
      <p className="mt-2">{text.lead(month)}</p>
      <p className="mt-2">{text.leaving(next)}</p>
      <table className="mt-4 w-full max-w-md text-left tabular-nums">
        <thead>
          <tr className="align-bottom text-sm text-neutral-600">
            <th scope="col" className="py-2 pr-4 font-semibold">{text.pace}</th>
            <th scope="col" className="py-2 text-right font-semibold">{text.rate(month)}</th>
          </tr>
        </thead>
        <tbody>
          {next.cases.map((c) => (
            <tr key={c.pace} className="border-t border-neutral-200">
              <td className="py-2">{signed(c.pace, 1, locale)}</td>
              <td className="py-2 text-right font-bold">{formatValue(c.rate, 1, locale)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}
