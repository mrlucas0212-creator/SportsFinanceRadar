import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import { getKnowledge } from "@/lib/kb";
import { citation, KB_KINDS, KB_TEXT, kbAlternates, kbPath, relatedEntries, type KbEntry, kbEntryAlternates } from "@/lib/kb-view";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { pageMeta } from "@/lib/social";
import { formatDate, jsonLd } from "@/lib/text";

const lead = (body: string) => { const first = body.split(/\n+/)[0]!.trim(); return first.length > 180 ? `${first.slice(0, 177).replace(/\s+\S*$/, "")}…` : first; };

export async function knowledgeMetadata(locale: Locale): Promise<Metadata> {
  const text = KB_TEXT[locale];
  const meta = pageMeta(locale, text.metaTitle, text.description, kbAlternates(locale));
  // Trang còn trống thì chưa mời máy tìm kiếm vào.
  return (await getKnowledge(locale)).length > 0 ? meta : { ...meta, robots: { index: false, follow: true } };
}

export async function entryMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const entry = (await getKnowledge(locale)).find((e) => e.slug === slug) ?? notFound();
  const other = await getKnowledge(locale === "vi" ? "en" : "vi");
  return pageMeta(locale, entry.title, lead(entry.body), kbEntryAlternates(entry, new Set(other.map((e) => e.slug))));
}

const sourceLine = (locale: Locale, e: KbEntry) => (e.source?.kind === "own" ? KB_TEXT[locale].own /* nơi dẫn của phép tự đo là tài liệu nội bộ, người đọc không mở được */ : citation({ source_title: e.source?.title ?? null, source_authors: e.source?.authors ?? null, source_year: e.source?.year ?? null, locator: e.locator }));

export async function KnowledgeList({ locale }: { locale: Locale }) {
  const text = KB_TEXT[locale];
  const all = await getKnowledge(locale);
  return (
    <article className="max-w-3xl">
      <Crumbs locale={locale} trail={[{ name: text.title, path: kbPath(locale) }]} />
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 text-lg">{text.lead}</p>
      {all.length === 0 && <p className="mt-8 text-neutral-700">{text.empty}</p>}
      {KB_KINDS.filter((kind) => all.some((e) => e.kind === kind)).map((kind) => (
        <section key={kind} aria-labelledby={kind} className="mt-10">
          <h2 id={kind} className="border-b-2 border-neutral-900 pb-2 text-xl font-bold">{text.kind[kind]}</h2>
          <ul>
            {all.filter((e) => e.kind === kind).map((e) => (
              <li key={e.slug} className="border-b border-neutral-200 py-3">
                <Link href={kbPath(locale, e.slug)} className="font-semibold hover:underline">{e.title}</Link>
                <p className="mt-1 text-neutral-700">{lead(e.body)}</p>
                <p className="mt-1 text-sm text-neutral-600">{text.confidence[e.confidence]}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

export async function KnowledgeView({ locale, slug }: { locale: Locale; slug: string }) {
  const text = KB_TEXT[locale];
  const all = await getKnowledge(locale);
  const entry = all.find((e) => e.slug === slug) ?? notFound();
  const source = sourceLine(locale, entry);
  const related = relatedEntries(entry, all);
  const data = {
    "@context": "https://schema.org", "@type": "Article", headline: entry.title, description: lead(entry.body), inLanguage: locale, dateModified: entry.updated_at,
    url: `${SITE_URL}${kbPath(locale, slug)}`, publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }, keywords: entry.tags.join(", "), ...(source && { citation: source }),
  };
  return (
    <article className="max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <Crumbs locale={locale} note={text.kind[entry.kind]} trail={[{ name: text.title, path: kbPath(locale) }, { name: entry.title, path: kbPath(locale, slug) }]} />
      <h1 className="mt-1 text-3xl font-bold">{entry.title}</h1>
      {entry.body.split(/\n{2,}/).map((p) => <p key={p} className="mt-4 text-lg leading-relaxed whitespace-pre-line">{p}</p>)}
      <dl className="mt-8 border-l-4 border-neutral-900 pl-4">
        <dt className="font-bold">{text.confidence[entry.confidence]}</dt>
        <dd className="text-neutral-700">{text.confidenceNote[entry.confidence]}</dd>
        {source && (
          <>
            <dt className="mt-3 font-bold">{text.source}</dt>
            <dd className="text-neutral-700">{entry.source?.url ? <a href={entry.source.url} rel="noopener" className="underline">{source}</a> : source}</dd>
          </>
        )}
        {(entry.valid_from || entry.valid_to) && (
          <>
            <dt className="mt-3 font-bold">{text.valid}</dt>
            <dd className="text-neutral-700">{[entry.valid_from && `${text.from} ${formatDate(entry.valid_from)}`, entry.valid_to && `${text.to} ${formatDate(entry.valid_to)}`].filter(Boolean).join(" ")}</dd>
          </>
        )}
        <dt className="mt-3 font-bold">{text.updated}</dt>
        <dd className="text-neutral-700"><time dateTime={entry.updated_at}>{formatDate(entry.updated_at)}</time></dd>
      </dl>
      {entry.tags.length > 0 && <p className="mt-6 text-sm text-neutral-600">{text.topics}: {entry.tags.join(", ")}</p>}
      {related.length > 0 && (
        <section aria-labelledby="cung-chu-de" className="mt-10">
          <h2 id="cung-chu-de" className="text-xl font-bold">{text.related}</h2>
          <ul className="mt-2">
            {related.map((e) => (
              <li key={e.slug} className="border-b border-neutral-200 py-2">
                <Link href={kbPath(locale, e.slug)} className="font-semibold hover:underline">{e.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
