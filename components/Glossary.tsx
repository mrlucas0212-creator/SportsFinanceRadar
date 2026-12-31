import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { findTerm, glossaryAlternates, glossaryPath, glossaryText, termById, TERMS, type Group } from "@/lib/glossary";
import type { Locale } from "@/lib/i18n";
import { termSetLd } from "@/lib/schema";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { jsonLd } from "@/lib/text";

export function glossaryMetadata(locale: Locale): Metadata {
  const text = glossaryText(locale);
  return pageMeta(locale, text.metaTitle, text.description, glossaryAlternates(locale));
}

export const termSlugs = (locale: Locale) => TERMS.map((t) => ({ locale, slug: t[locale].slug }));

export function termMetadata(locale: Locale, slug: string): Metadata {
  const term = findTerm(locale, slug) ?? notFound(), text = glossaryText(locale);
  return pageMeta(locale, text.termTitle(term[locale].term), term[locale].short, glossaryAlternates(locale, term));
}

const GROUPS: Group[] = ["forecast", "football", "finance"];

export function GlossaryList({ locale }: { locale: Locale }) {
  const text = glossaryText(locale);
  return (
    <article className="max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(termSetLd({ name: SITE_NAME, url: SITE_URL }, { name: text.title, description: text.description, path: glossaryPath(locale), locale, terms: TERMS.map((t) => ({ name: t[locale].term, short: t[locale].short, path: glossaryPath(locale, t) })) })) }} />
      <Crumbs locale={locale} trail={[{ name: text.title, path: glossaryPath(locale) }]} />
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 text-lg">{text.lead}</p>
      {GROUPS.map((group) => (
        <section key={group} aria-labelledby={group} className="mt-10">
          <h2 id={group} className="border-b-2 border-neutral-900 pb-2 text-xl font-bold">
            {text.groups[group]}
          </h2>
          <dl>
            {TERMS.filter((t) => t.group === group).map((t) => (
              <div key={t.id} className="border-b border-neutral-200 py-3">
                <dt>
                  <Link href={glossaryPath(locale, t)} className="font-semibold hover:underline">
                    {t[locale].term}
                  </Link>
                </dt>
                <dd className="mt-1 text-neutral-700">{t[locale].short}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </article>
  );
}

export function TermView({ locale, slug }: { locale: Locale; slug: string }) {
  const term = findTerm(locale, slug) ?? notFound();
  const text = glossaryText(locale);
  const words = term[locale];
  const data = {
    "@context": "https://schema.org", "@type": "DefinedTerm", name: words.term, description: words.short, url: `${SITE_URL}${glossaryPath(locale, term)}`, inLanguage: locale,
    inDefinedTermSet: { "@type": "DefinedTermSet", name: `${SITE_NAME}: ${text.title}`, url: `${SITE_URL}${glossaryPath(locale)}` },
  };
  return (
    <article className="max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <Crumbs locale={locale} trail={[{ name: text.title, path: glossaryPath(locale) }, { name: words.term, path: glossaryPath(locale, term) }]} />
      <h1 className="mt-1 text-3xl font-bold">{words.term}</h1>
      <p className="mt-3 text-lg">{words.short}</p>
      {words.body.map((p) => (
        <p key={p} className="mt-4">
          {p}
        </p>
      ))}
      {words.example && (
        <aside className="mt-6 border-l-4 border-neutral-900 pl-4">
          <h2 className="font-bold">{text.example}</h2>
          <p className="mt-1">{words.example}</p>
        </aside>
      )}
      {term.see && (
        <p className="mt-6">
          <Link href={term.see[locale]} className="font-semibold underline">
            {text.see}
          </Link>
        </p>
      )}
      <section aria-labelledby="xem-them" className="mt-10">
        <h2 id="xem-them" className="text-xl font-bold">
          {text.related}
        </h2>
        <ul className="mt-2">
          {term.related.map((id) => termById(id)!).map((t) => (
            <li key={t.id} className="border-b border-neutral-200 py-2">
              <Link href={glossaryPath(locale, t)} className="font-semibold hover:underline">
                {t[locale].term}
              </Link>
              <span className="text-neutral-700">: {t[locale].short}</span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
