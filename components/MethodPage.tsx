import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import { getMatchModel } from "@/lib/football";
import type { Locale } from "@/lib/i18n";
import { methodAlternates, methodPath, methodText } from "@/lib/method-text";

export function methodMetadata(locale: Locale): Metadata {
  const text = methodText(locale);
  return pageMeta(locale, text.metaTitle, text.description, methodAlternates(locale));
}

/** Trang giải thích cách tính. Chữ là tĩnh; riêng số liệu kiểm lại đọc từ phiên bản mô hình đang dùng. */
export async function MethodPage({ locale }: { locale: Locale }) {
  const text = methodText(locale);
  const backtest = (await getMatchModel())?.backtest ?? null;
  const [first, ...rest] = text.sections;
  const scoring = rest.length - 1; // bảng kiểm lại đứng ngay trước mục cuối
  const block = (s: (typeof text.sections)[number]) => (
    <section key={s.id} aria-labelledby={s.id} className="mt-10">
      <h2 id={s.id} className="text-xl font-bold">
        {s.title}
      </h2>
      {s.body.map((p) => (
        <p key={p} className="mt-3">
          {p}
        </p>
      ))}
      {s.points && (
        <ul className="mt-3 list-disc space-y-2 pl-5">
          {s.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <article className="max-w-3xl">
      <Crumbs locale={locale} trail={[{ name: text.title, path: methodPath(locale) }]} />
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 text-lg">{text.lead}</p>
      <nav aria-label={text.title} className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {text.sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="py-1 underline hover:text-accent">
            {s.title}
          </a>
        ))}
      </nav>
      {first && block(first)}
      {rest.slice(0, scoring).map(block)}
      <section aria-labelledby="kiem-lai" className="mt-10">
        <h2 id="kiem-lai" className="text-xl font-bold">
          {text.record.title}
        </h2>
        {backtest ? (
          <>
            <p className="mt-3">{text.record.intro(backtest)}</p>
            <table className="mt-4 w-full tabular-nums">
              <thead className="border-b-2 border-neutral-900 text-sm">
                <tr>
                  {text.record.head.map((h, i) => (
                    <th key={i} scope="col" className={i ? "px-2 py-2 text-right" : "py-2 text-left"}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {text.record.rows(backtest).map(([label, model, base]) => (
                  <tr key={label} className="border-b border-neutral-200">
                    <th scope="row" className="py-2 text-left font-normal">
                      {label}
                    </th>
                    <td className="px-2 text-right font-bold">{model}</td>
                    <td className="px-2 text-right">{base}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-sm text-neutral-600">{text.record.note}</p>
          </>
        ) : (
          <p className="mt-3 text-neutral-600">{text.record.none}</p>
        )}
      </section>
      {rest.slice(scoring).map(block)}
    </article>
  );
}
