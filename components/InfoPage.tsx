import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n";
import { FEEDBACK_URL, infoAlternates, infoText, type InfoPage as Page } from "@/lib/info-text";

export function infoMetadata(page: Page, locale: Locale): Metadata {
  const text = infoText(page, locale);
  return pageMeta(locale, text.title, text.description, infoAlternates(page, locale));
}

/** Trang thông tin tĩnh: giới thiệu, quyền riêng tư, miễn trừ trách nhiệm. */
export function InfoPage({ page, locale }: { page: Page; locale: Locale }) {
  const text = infoText(page, locale);
  return (
    <article className="max-w-3xl">
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 text-lg">{text.lead}</p>
      {text.sections.map((s) => (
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
      ))}
      <p className="mt-10">
        <a className="underline" href={FEEDBACK_URL} rel="noopener">
          {text.feedback}
        </a>
      </p>
      <p className="mt-2 text-sm text-neutral-600">{text.updated}</p>
    </article>
  );
}
