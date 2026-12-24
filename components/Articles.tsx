import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ARTICLE_TEXT, articleAlternates, articleLd, articlePath, authorAlternates, authorPath, formatDay, listAlternates, type Article, type ArticleSummary } from "@/lib/article-view";
import { getArticle, getArticles, getAuthor, getArticlesAbout } from "@/lib/articles";
import type { Locale } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { pageMeta, social } from "@/lib/social";
import { ArticleCover, ArticleMatch } from "@/components/ArticleMatch";
import { termsIn } from "@/lib/article-terms";
import { glossaryPath, glossaryText } from "@/lib/glossary";
import manifest from "@/lib/cards-manifest.json";
import { cardImage, type CardManifest } from "@/lib/cards";
import { jsonLd } from "@/lib/text";
import { leaguePath, teamPath } from "@/lib/football-view";
import { LEAGUES } from "@/lib/leagues";
import { matchPath } from "@/lib/match-view";

const crumbs = (locale: Locale, last: string, middle = true) => {
  const text = ARTICLE_TEXT[locale];
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-neutral-600">
      <ol className="flex flex-wrap gap-x-2">
        <li><Link href={`/${locale}`} className="hover:underline">{text.home}</Link> ›</li>
        {middle && <li><Link href={articlePath(locale)} className="hover:underline">{text.title}</Link> ›</li>}
        <li aria-current="page" className="min-w-0 truncate">{last}</li>
      </ol>
    </nav>
  );
};

export function ArticleList({ articles, locale }: { articles: ArticleSummary[]; locale: Locale }) {
  const text = ARTICLE_TEXT[locale];
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {articles.map((a) => (
        <li key={a.slug} className="rounded-xl border border-neutral-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">{text.kind[a.kind]}</p>
          <h3 className="mt-1 font-display text-lg font-semibold leading-snug"><Link href={articlePath(locale, a.slug)} className="hover:underline">{a.title}</Link></h3>
          <p className="mt-2 text-sm text-neutral-700">{a.summary}</p>
          <p className="mt-3 text-xs text-neutral-600">{a.author.name} · <time dateTime={a.published_at}>{formatDay(a.published_at, locale)}</time></p>
        </li>
      ))}
    </ul>
  );
}

export function articlesMetadata(locale: Locale): Metadata {
  const text = ARTICLE_TEXT[locale];
  return pageMeta(locale, text.title, text.description, listAlternates(locale));
}

export async function ArticlesIndex({ locale }: { locale: Locale }) {
  const text = ARTICLE_TEXT[locale];
  const articles = await getArticles(locale, 60);
  return (
    <div>
      {crumbs(locale, text.title, false)}
      <h1 className="mt-2 font-display text-3xl font-semibold">{text.title}</h1>
      <p className="mt-2 max-w-prose text-neutral-700">{text.description}</p>
      <div className="mt-6">{articles.length > 0 ? <ArticleList articles={articles} locale={locale} /> : <p className="text-neutral-600">{text.empty}</p>}</div>
    </div>
  );
}

export function articleMetadata(a: Article): Metadata {
  const shared = pageMeta(a.lang, a.seo_title || a.title, a.seo_description || a.summary, articleAlternates(a));
  // Bài gắn trận dùng thẻ ảnh của trận khi chia sẻ; bài khác giữ thẻ chung của trang.
  const card = a.links.match ? social(a.lang, { title: a.title, description: a.summary, path: articleAlternates(a).canonical }, { match: a.links.match.id }) : shared;
  return {
    ...shared,
    twitter: card.twitter,
    ...(a.noindex && { robots: { index: false, follow: true } }),
    openGraph: { ...shared.openGraph, images: card.openGraph?.images ?? shared.openGraph?.images, type: "article", publishedTime: a.published_at, modifiedTime: a.updated_at, authors: [a.author.name] },
  };
}

const TERMS_TITLE = { vi: "Thuật ngữ trong bài", en: "Terms used here" } as const;
const LAYER_STYLE = { data: "border-neutral-300 text-neutral-700", model: "border-accent text-accent", mystic: "border-mystic text-mystic" } as const;

export function ArticleView({ article: a }: { article: Article }) {
  const locale = a.lang;
  const text = ARTICLE_TEXT[locale];
  const league = a.links.competition && LEAGUES.find((l) => l.key === a.links.competition!.slug_en);
  const related: [string, string][] = [
    ...(a.links.match ? [[matchPath(locale, a.links.match), `${a.links.match.home} – ${a.links.match.away}`] as [string, string]] : []),
    ...(a.links.team ? [[teamPath(locale, a.links.team.slug_en), a.links.team.name_en] as [string, string]] : []),
    ...(league ? [[leaguePath(locale, league.key), league.name[locale]] as [string, string]] : []),
  ];
  const terms = termsIn(locale, [a.title, a.summary, a.body.answer_box, ...a.body.sections.flatMap((s) => [s.heading, ...s.paragraphs])]);
  return (
    <article className="mx-auto max-w-2xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(articleLd(a, { name: SITE_NAME, url: SITE_URL }, a.links.match ? cardImage(manifest as CardManifest, a.lang, { match: a.links.match.id }) : null)) }} />
      {crumbs(locale, a.title)}
      <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-accent">{text.kind[a.kind]}</p>
      <h1 className="mt-1 font-display text-3xl font-semibold leading-tight sm:text-4xl">{a.title}</h1>
      <p className="mt-3 text-sm text-neutral-600">
        {text.by}: <Link href={authorPath(locale, a.author.slug)} className="font-semibold hover:underline">{a.author.name}</Link>
        {" · "}{text.published} <time dateTime={a.published_at}>{formatDay(a.published_at, locale)}</time>
        {a.updated_at.slice(0, 10) !== a.published_at.slice(0, 10) && <>{" · "}{text.updated} <time dateTime={a.updated_at}>{formatDay(a.updated_at, locale)}</time></>}
      </p>
      <p className="mt-5 text-lg font-semibold leading-relaxed">{a.summary}</p>
      {a.links.match && <ArticleCover matchId={a.links.match.id} locale={locale} alt={a.title} />}
      {a.body.answer_box && (
        <aside aria-label={text.answer} className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">{text.answer}</p>
          <p className="mt-1 text-lg leading-relaxed">{a.body.answer_box}</p>
        </aside>
      )}
      {a.links.match && <ArticleMatch matchId={a.links.match.id} locale={locale} />}
      {a.body.sections.map((s, i) => (
        <section key={i} className="mt-8">
          <p className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${LAYER_STYLE[s.layer]}`}>{text.layer[s.layer]}</p>
          <h2 className="mt-2 font-display text-2xl font-semibold">{s.heading}</h2>
          {s.layer === "mystic" && <p className="mt-1 text-sm text-mystic">{text.mysticNote}</p>}
          {s.paragraphs.map((p, j) => <p key={j} className="mt-4 text-lg leading-relaxed">{p}</p>)}
        </section>
      ))}
      {a.body.key_numbers.length > 0 && (
        <details className="mt-10 rounded-xl border border-neutral-200 px-4">
          <summary className="flex min-h-11 cursor-pointer items-center"><h2 id="facts" className="font-display text-xl font-semibold">{text.facts}</h2><span aria-hidden="true" className="ml-auto text-neutral-600">▾</span></summary>
          <table className="mt-1 mb-3 w-full text-left">
            <thead className="sr-only"><tr><th scope="col">{text.fact}</th><th scope="col">{text.value}</th></tr></thead>
            <tbody className="divide-y divide-neutral-200 border-y border-neutral-200">
              {a.body.key_numbers.map((k, i) => (
                <tr key={i}><th scope="row" className="py-2 pr-4 font-normal text-neutral-700">{k.label}</th><td className="py-2 text-right font-semibold tabular-nums">{k.value}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {terms.length > 0 && (
        <section aria-labelledby="terms" className="mt-10">
          <h2 id="terms" className="font-display text-xl font-semibold">{TERMS_TITLE[locale]}</h2>
          <ul className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200">
            {terms.map((t) => (
              <li key={t.id}>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t[locale].term}<span aria-hidden="true" className="ml-auto text-neutral-600">▾</span></summary>
                  <p className="pb-2 text-neutral-700">{t[locale].short}</p>
                  <p className="pb-3"><Link href={glossaryPath(locale, t)} className="text-sm font-semibold underline">{glossaryText(locale).title}: {t[locale].term}</Link></p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      {a.body.faq.length > 0 && (
        <section aria-labelledby="faq" className="mt-10">
          <h2 id="faq" className="font-display text-xl font-semibold">{text.faq}</h2>
          <dl className="mt-3 space-y-4">{a.body.faq.map((f, i) => (<div key={i}><dt className="font-semibold">{f.q}</dt><dd className="mt-1 text-neutral-700">{f.a}</dd></div>))}</dl>
        </section>
      )}
      {related.length > 0 && (
        <nav aria-label={text.related} className="mt-10">
          <h2 className="font-display text-xl font-semibold">{text.related}</h2>
          <ul className="mt-2 flex flex-wrap gap-2">{related.map(([href, name]) => <li key={href}><Link href={href} className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-4 font-semibold hover:bg-neutral-50">{name}</Link></li>)}</ul>
        </nav>
      )}
      {a.sources.length > 0 && (
        <section aria-labelledby="sources" className="mt-10">
          <h2 id="sources" className="font-display text-xl font-semibold">{text.sources}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{a.sources.map((s, i) => <li key={i}><a href={s.url} rel="noopener nofollow" className="underline">{s.name}</a></li>)}</ul>
        </section>
      )}
      <p className="mt-10 border-t border-neutral-200 pt-4 text-sm text-neutral-600">{text.disclaimer}</p>
    </article>
  );
}

/** Trang một bài theo ngôn ngữ của đường dẫn; không có thì 404. */
export async function findArticle(locale: Locale, slug: string): Promise<Article> {
  return (await getArticle(locale, slug)) ?? notFound();
}

export async function authorMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const author = (await getAuthor(slug)) ?? notFound();
  return pageMeta(locale, author.name, ARTICLE_TEXT[locale].authorDescription(author.name), authorAlternates(locale, slug));
}

export async function AuthorView({ locale, slug }: { locale: Locale; slug: string }) {
  const text = ARTICLE_TEXT[locale];
  const author = (await getAuthor(slug)) ?? notFound();
  const articles = await getArticles(locale, 60, slug);
  const bio = locale === "vi" ? author.bio_vi : author.bio_en;
  const ld = { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { "@type": slug === "ban-bien-tap" ? "Organization" : "Person", name: author.name, description: bio || undefined, url: `${SITE_URL}${authorPath(locale, slug)}` } };
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      {crumbs(locale, author.name)}
      <h1 className="mt-2 font-display text-3xl font-semibold">{author.name}</h1>
      {bio && <p className="mt-3 max-w-prose text-lg text-neutral-700">{bio}</p>}
      <h2 className="mt-8 font-display text-xl font-semibold">{text.articlesBy(author.name)}</h2>
      <div className="mt-4">{articles.length > 0 ? <ArticleList articles={articles} locale={locale} /> : <p className="text-neutral-600">{text.empty}</p>}</div>
    </div>
  );
}

/** Khối "bài viết về đội này / trận này" ở trang đội và trang trận. Không có bài thì không hiện gì. */
export async function ArticlesAbout({ locale, about, name }: { locale: Locale; about: { team_id: number } | { match_id: number }; name?: string }) {
  const articles = await getArticlesAbout(locale, about);
  if (articles.length === 0) return null;
  const text = ARTICLE_TEXT[locale];
  return (
    <section aria-labelledby="bai-lien-quan" className="mt-10">
      <h2 id="bai-lien-quan" className="text-2xl font-bold">{name ? text.about(name) : text.aboutMatch}</h2>
      <div className="mt-4"><ArticleList articles={articles} locale={locale} /></div>
    </section>
  );
}
