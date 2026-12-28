import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound, permanentRedirect } from "next/navigation";
import { ARTICLE_TEXT, articleAlternates, articleLd, articlePath, figuresAsOf, authorAlternates, authorPath, formatDay, listAlternates, type Article, type NewsItem } from "@/lib/article-view";
import { getArticle, getArticleIndex, getArticlePage, getArticles, getAuthor, getArticlesAbout, getMovedSlug } from "@/lib/articles";
import { getIndicators } from "@/lib/indicators";
import { getMatchFaces } from "@/lib/match-faces";
import { arrangeNews, byFilter, newsFilters, nextReads, NEWS_TEXT, pageHref, pageOf, pagesOf } from "@/lib/news-view";
import { LeadCard, NewsGrid } from "@/components/News";
import { ZoneNote } from "@/components/LocalTime";
import { scoreboardPath } from "@/lib/scoreboard-view";
import type { Locale } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { pageMeta, social } from "@/lib/social";
import { ArticleCover, ArticleMatch } from "@/components/ArticleMatch";
import { InlineText } from "@/components/Rich";
import { RichBlocks } from "@/components/RichBlocks";
import { figuresOf, imageUrl, plainBody, readImage } from "@/lib/rich";
import { PhotoView } from "@/components/Rich";
import { termsIn } from "@/lib/article-terms";
import { glossaryPath, glossaryText } from "@/lib/glossary";
import manifest from "@/lib/cards-manifest.json";
import { cardImage, type CardManifest } from "@/lib/cards";
import { jsonLd } from "@/lib/text";
import { leaguePath, teamPath } from "@/lib/football-view";
import { canLive } from "@/lib/live-facts";
import { LEAGUES } from "@/lib/leagues";
import { matchPath, outcomeOf } from "@/lib/match-view";

export const FILTER_PARAM: Record<Locale, string> = { vi: "muc", en: "topic" };
/** Đọc đồng hồ ở máy chủ: trang này dựng theo từng lượt xem. */
const requestTime = () => Date.now();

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

type RawPage = string | string[] | undefined;
/** Trang thứ mấy, đọc từ đường dẫn; viết sai dạng thì 404. */
const pageFrom = (raw: RawPage): number => pageOf(raw) ?? notFound();

/** Từ trang 2: tên và địa chỉ riêng. Hai ngôn ngữ có số bài khác nhau nên không khai bản kia. */
const pagedMeta = (locale: Locale, title: string, description: string, base: ReturnType<typeof listAlternates>, page: number): Metadata =>
  page === 1 ? pageMeta(locale, title, description, base) : pageMeta(locale, NEWS_TEXT[locale].titled(title, page), description, { canonical: pageHref(base.canonical, locale, page) });

/** Danh sách đã lọc là một góc nhìn của danh sách đủ: từ trang 2 không đưa vào máy tìm kiếm, máy vẫn theo liên kết. */
export function articlesMetadata(locale: Locale, page: RawPage, filter: RawPage): Metadata {
  const text = ARTICLE_TEXT[locale], n = pageFrom(page);
  return { ...pagedMeta(locale, text.title, text.description, listAlternates(locale), n), ...(n > 1 && filter !== undefined && { robots: { index: false, follow: true } }) };
}

function Pager({ locale, page, pages, href }: { locale: Locale; page: number; pages: number; href: (n: number) => string }) {
  if (pages < 2) return null;
  const words = NEWS_TEXT[locale];
  const link = "inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-4 font-semibold hover:border-neutral-900";
  return (
    <nav aria-label={words.pages} className="mt-10 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-neutral-200 pt-5 text-sm">
      <span>{page > 1 && <Link href={href(page - 1)} rel="prev" className={link}>← {words.newer}</Link>}</span>
      <span className="text-neutral-600 tabular-nums">{words.page(page, pages)}</span>
      <span className="text-right">{page < pages && <Link href={href(page + 1)} rel="next" className={link}>{words.older} →</Link>}</span>
    </nav>
  );
}

/** Trang Tin tức. Dựng theo từng lượt xem nên bài vừa đăng hiện ngay. Lọc bằng đường dẫn (`?muc=`), không cần JavaScript. */
export async function ArticlesIndex({ locale, filter, page: raw }: { locale: Locale; filter: string | null; page: RawPage }) {
  const text = ARTICLE_TEXT[locale], words = NEWS_TEXT[locale], page = pageFrom(raw);
  const all = await getArticleIndex(locale);
  const filters = newsFilters(locale, all);
  const active = filters.some((f) => f.key === filter) ? filter : null;
  const pages = pagesOf(byFilter(all, active).length);
  if (page > pages) notFound();
  const items = await getArticlePage(locale, page, { filter: active });
  const { faces, attribution } = await getMatchFaces(items.map((a) => a.match_id));
  const { lead, upcoming, checked, more } = arrangeNews(items, faces, requestTime());
  const leadFace = lead?.match_id ? faces.get(lead.match_id) : undefined;
  const chip = (key: string | null, label: string, count: number) => (
    <li key={key ?? "all"}>
      <Link href={key ? `${articlePath(locale)}?${FILTER_PARAM[locale]}=${key}` : articlePath(locale)} aria-current={active === key ? "page" : undefined}
        className="flex min-h-11 items-center gap-1.5 rounded-full border border-neutral-300 px-4 text-sm font-semibold whitespace-nowrap hover:border-neutral-900 aria-[current=page]:border-neutral-900 aria-[current=page]:bg-neutral-900 aria-[current=page]:text-white">
        {label}<span className="text-xs font-normal opacity-80">{count}</span>
      </Link>
    </li>
  );
  const group = (id: string, title: string, list: NewsItem[]) => list.length > 0 && (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="mb-4 font-display text-2xl font-semibold">{title}</h2>
      <NewsGrid items={list} faces={faces} locale={locale} />
    </section>
  );
  return (
    <div>
      {crumbs(locale, text.title, false)}
      <h1 className="mt-2 font-display text-3xl font-semibold">{page > 1 ? words.titled(text.title, page) : text.title}</h1>
      <p className="mt-2 max-w-prose text-neutral-700">{text.description}</p>
      {filters.length > 0 && <nav aria-label={words.filter} className="-mx-4 mt-5 overflow-x-auto px-4 [scrollbar-width:none]"><ul className="flex gap-2">{chip(null, words.every, all.length)}{filters.map((f) => chip(f.key, f.label, f.count))}</ul></nav>}
      {page > 1 ? <div className="mt-6"><NewsGrid items={items} faces={faces} locale={locale} /></div> : lead ? <div className="mt-6"><LeadCard item={lead} faces={faces} locale={locale} label={leadFace && outcomeOf(leadFace.match) === null ? words.lead : words.newest} /></div> : (
        <div className="mt-6 rounded-2xl border border-neutral-200 p-6">
          <p className="text-neutral-700">{words.empty}</p>
          <p className="mt-3 flex flex-wrap gap-3">
            {[[`/${locale}`, words.links.home], [scoreboardPath(locale), words.links.score]].map(([href, label]) => <Link key={href} href={href!} className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-4 font-semibold hover:bg-neutral-50">{label}</Link>)}
          </p>
        </div>
      )}
      {page === 1 && <>
        {group("sap-da", words.upcoming, upcoming)}
        {group("da-da", words.checked, checked)}
        {group("khac", words.more, more)}
      </>}
      <Pager locale={locale} page={page} pages={pages} href={(n) => pageHref(articlePath(locale), locale, n, active ? { param: FILTER_PARAM[locale], key: active } : null)} />
      {attribution && <p className="mt-8 text-xs text-neutral-600"><ZoneNote locale={locale} /> {attribution}</p>}
    </div>
  );
}

/** Ảnh bìa người viết đã chọn; không có thì ảnh chụp đầu tiên trong bài, trừ bài gắn trận: thẻ của trận có hai đội và xác suất đã khoá. */
function photoOf(a: Article) {
  const base = process.env.SUPABASE_URL, f = readImage(a.body.cover) ?? (a.links.match ? undefined : figuresOf(a.body).find((x) => x.kind === "image"));
  return base && f ? { url: imageUrl(base, f.file), w: f.w, h: f.h, alt: f.alt, credit: f.credit, licence: f.source } : null;
}
function shareOf(a: Article): Parameters<typeof cardImage>[2] {
  if (a.links.match) return { match: a.links.match.id };
  const slug = figuresOf(a.body).find((x) => x.kind === "indicator")?.slug, cards = manifest as CardManifest;
  if (slug && cards.indicators?.[slug]?.[a.lang]) return { indicator: slug };
  return { team: a.links.team?.id, league: LEAGUES.find((l) => l.key === a.links.competition?.slug_en)?.key };
}

export function articleMetadata(a: Article): Metadata {
  const shared = pageMeta(a.lang, a.seo_title || a.title, a.seo_description || a.summary, articleAlternates(a));
  // Ảnh khi chia sẻ: ảnh bìa đã chọn; thẻ của trận; bài không gắn trận thì ảnh chụp đầu tiên, rồi thẻ của chỉ số trong bài, của đội, của giải; cuối cùng là thẻ chung của trang.
  const card = social(a.lang, { title: a.title, description: a.summary, path: articleAlternates(a).canonical }, shareOf(a)), photo = photoOf(a);
  return {
    ...shared,
    twitter: photo ? { ...card.twitter, card: "summary_large_image", images: [photo.url] } : card.twitter,
    ...(a.noindex && { robots: { index: false, follow: true } }),
    openGraph: { ...shared.openGraph, images: photo ? [{ url: photo.url, width: photo.w, height: photo.h, alt: photo.alt }] : (card.openGraph?.images ?? shared.openGraph?.images), type: "article", publishedTime: a.published_at, modifiedTime: a.updated_at, authors: [a.author.name] },
  };
}

const TERMS_TITLE = { vi: "Thuật ngữ trong bài", en: "Terms used here" } as const;
const LAYER_STYLE = { data: "border-neutral-300 text-neutral-700", model: "border-accent text-accent", mystic: "border-mystic text-mystic" } as const;

/** `preview`: bản xem trước trong trang quản trị; cùng khung vẽ với trang thật, chỉ bỏ dữ liệu có cấu trúc. */
export function ArticleView({ article: a, preview = false }: { article: Article; preview?: boolean }) {
  const locale = a.lang;
  const text = ARTICLE_TEXT[locale];
  const league = a.links.competition && LEAGUES.find((l) => l.key === a.links.competition!.slug_en);
  const related: [string, string][] = [
    ...(a.links.match ? [[matchPath(locale, a.links.match), `${a.links.match.home} – ${a.links.match.away}`] as [string, string]] : []),
    ...(a.links.team ? [[teamPath(locale, a.links.team.slug_en), a.links.team.name_en] as [string, string]] : []),
    ...(league ? [[leaguePath(locale, league.key), league.name[locale]] as [string, string]] : []),
  ];
  const asOf = figuresAsOf(a), live = canLive(a.kind) && a.body.key_numbers.some((k) => k.live), money = a.kind === "finance" || (live && a.body.key_numbers.some((k) => k.live?.ref.startsWith("indicator:")));
  const plain = plainBody(a.body), cover = readImage(a.body.cover), base = process.env.SUPABASE_URL;
  const terms = termsIn(locale, [a.title, a.summary, plain.answer_box, ...plain.sections.flatMap((s) => [s.heading, ...s.paragraphs])]);
  return (
    <article className="mx-auto max-w-2xl">
      {!preview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(articleLd(a, { name: SITE_NAME, url: SITE_URL }, photoOf(a) ?? cardImage(manifest as CardManifest, a.lang, shareOf(a)))) }} />}
      {crumbs(locale, a.title)}
      <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-accent">{text.kind[a.kind]}</p>
      <h1 className="mt-1 font-display text-3xl font-semibold leading-tight sm:text-4xl">{a.title}</h1>
      <p className="mt-3 text-sm text-neutral-600">
        {text.by}: <Link href={authorPath(locale, a.author.slug)} className="font-semibold hover:underline">{a.author.name}</Link>
        {" · "}{text.published} <time dateTime={a.published_at}>{formatDay(a.published_at, locale)}</time>
        {a.updated_at.slice(0, 10) !== a.published_at.slice(0, 10) && <>{" · "}{text.updated} <time dateTime={a.updated_at}>{formatDay(a.updated_at, locale)}</time></>}
      </p>
      {a.body.origin === "machine" && <p className="mt-1 text-sm text-neutral-600">{text.machine}</p>}
      {live && <p className="mt-1 text-sm text-neutral-600">{text.live[0]} <a href="#facts" className="underline">{text.live[1]}</a>.</p>}
      {asOf && <p className="mt-1 text-sm text-neutral-600">{asOf}</p>}
      <p className="mt-5 text-lg font-semibold leading-relaxed">{a.summary}</p>
      {a.corrections.length > 0 && (
        <aside aria-label={text.corrections} className="mt-5 rounded-xl border border-neutral-300 px-4 py-3 text-sm">
          <h2 className="font-semibold">{text.corrections}</h2>
          <ul className="mt-1 space-y-1">{a.corrections.map((c, i) => <li key={i}><time dateTime={c.made_at} className="text-neutral-600">{formatDay(c.made_at, locale)}</time>: {c.note}</li>)}</ul>
        </aside>
      )}
      {cover && base ? <PhotoView figure={cover} base={base} locale={locale} first /> : a.links.match && <ArticleCover matchId={a.links.match.id} locale={locale} alt={a.title} />}
      {a.body.answer_box && (
        <aside aria-label={text.answer} className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">{text.answer}</p>
          <p className="mt-1 text-lg leading-relaxed"><InlineText text={a.body.answer_box} facts={a.body.key_numbers} /></p>
        </aside>
      )}
      {a.links.match && <ArticleMatch matchId={a.links.match.id} locale={locale} />}
      {a.body.sections.map((s, i) => (
        <section key={i} className="mt-8">
          <p className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${LAYER_STYLE[s.layer]}`}>{text.layer[s.layer]}</p>
          <h2 className="mt-2 font-display text-2xl font-semibold">{s.heading}</h2>
          {s.layer === "mystic" && <p className="mt-1 text-sm text-mystic">{text.mysticNote}</p>}
          <RichBlocks paragraphs={s.paragraphs} facts={a.body.key_numbers} locale={locale} />
        </section>
      ))}
      {a.body.key_numbers.length > 0 && (
        <details open={live} className="mt-10 rounded-xl border border-neutral-200 px-4">
          <summary className="flex min-h-11 cursor-pointer items-center"><h2 id="facts" className="font-display text-xl font-semibold">{text.facts}</h2><span aria-hidden="true" className="ml-auto text-neutral-600">▾</span></summary>
          <table className="mt-1 mb-3 w-full text-left">
            <thead className="sr-only"><tr><th scope="col">{text.fact}</th><th scope="col">{text.value}</th></tr></thead>
            <tbody className="divide-y divide-neutral-200 border-y border-neutral-200">
              {a.body.key_numbers.map((k, i) => (
                <tr key={i}><th scope="row" className="py-2 pr-4 font-normal text-neutral-700">{k.label}{live && k.live && <span className="block text-sm text-neutral-600">{text.liveRow} {k.live.as_of}, {k.live.source}</span>}</th><td className={`py-2 text-right font-semibold tabular-nums ${k.live ? "whitespace-nowrap" : ""}`}>{k.value}</td></tr>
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
      <NextReads article={a} />
      <p className="mt-10 border-t border-neutral-200 pt-4 text-sm text-neutral-600">{money ? text.financeDisclaimer : text.disclaimer}</p>
      {a.kind === "finance" && <SourceNotices sources={a.sources} />}
      {a.notices?.map((n) => <p key={n} lang="en" className="mt-2 text-xs text-neutral-600">{n}</p>)}
    </article>
  );
}

/** Câu ghi nguồn mà điều khoản bắt buộc (Fed New York, ECB) ở mọi nơi hiện số của họ. */
async function SourceNotices({ sources }: { sources: Article["sources"] }) {
  const all = (await getIndicators()).map((x) => x.indicator.source);
  const notices = new Set(all.flatMap((s) => (s.attribution && sources.some((x) => x.name === s.name) ? [s.attribution] : [])));
  return [...notices].map((n) => <p key={n} lang="en" className="mt-2 text-xs text-neutral-600">{n}</p>);
}

/** Không thấy bài ở đường dẫn này: bài đã đổi đường dẫn thì chuyển hướng vĩnh viễn sang chỗ mới. */
export async function redirectIfMoved(locale: Locale, slug: string): Promise<void> {
  const moved = await getMovedSlug(locale, slug);
  if (moved) permanentRedirect(articlePath(locale, moved));
}

/** Trang một bài theo ngôn ngữ của đường dẫn; không có thì 404. */
export async function findArticle(locale: Locale, slug: string): Promise<Article> {
  // Danh sách cho mục "Đọc tiếp" đi cùng lúc với bài, thay vì chờ tới lúc vẽ cuối trang. Lỗi của nó để nơi dùng báo.
  void getArticles(locale, 12).catch(() => {});
  const article = await getArticle(locale, slug);
  if (article) return article;
  await redirectIfMoved(locale, slug);
  notFound();
}

export async function authorMetadata(locale: Locale, slug: string, page: RawPage): Promise<Metadata> {
  const author = (await getAuthor(slug)) ?? notFound();
  return pagedMeta(locale, author.name, ARTICLE_TEXT[locale].authorDescription(author.name), authorAlternates(locale, slug), pageFrom(page));
}

async function NextReads({ article: a }: { article: Article }) {
  const items = nextReads(await getArticles(a.lang, 12), { slug: a.slug, league: a.links.competition?.slug_en ?? null }, 2);
  if (items.length === 0) return null;
  const { faces } = await getMatchFaces(items.map((x) => x.match_id));
  return (
    <section aria-labelledby="doc-tiep" className="mt-10">
      <h2 id="doc-tiep" className="mb-4 font-display text-xl font-semibold">{NEWS_TEXT[a.lang].next}</h2>
      <NewsGrid items={items} faces={faces} locale={a.lang} columns="sm:grid-cols-2" />
    </section>
  );
}

export async function AuthorView({ locale, slug, page: raw }: { locale: Locale; slug: string; page: RawPage }) {
  const text = ARTICLE_TEXT[locale], page = pageFrom(raw);
  const author = (await getAuthor(slug)) ?? notFound();
  const pages = pagesOf((await getArticleIndex(locale, slug)).length);
  if (page > pages) notFound();
  const articles = await getArticlePage(locale, page, { author: slug });
  const bio = locale === "vi" ? author.bio_vi : author.bio_en;
  const ld = { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { "@type": slug === "ban-bien-tap" ? "Organization" : "Person", name: author.name, description: bio || undefined, url: `${SITE_URL}${authorPath(locale, slug)}` } };
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      {crumbs(locale, author.name)}
      <h1 className="mt-2 font-display text-3xl font-semibold">{author.name}</h1>
      {bio && <p className="mt-3 max-w-prose text-lg text-neutral-700">{bio}</p>}
      <h2 className="mt-8 font-display text-xl font-semibold">{text.articlesBy(author.name)}</h2>
      <div className="mt-4">{articles.length > 0 ? <NewsGrid items={articles} locale={locale} columns="sm:grid-cols-2" /> : <p className="text-neutral-600">{text.empty}</p>}</div>
      <Pager locale={locale} page={page} pages={pages} href={(n) => pageHref(authorPath(locale, slug), locale, n)} />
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
      <div className="mt-4"><NewsGrid items={articles} locale={locale} columns="sm:grid-cols-2" /></div>
    </section>
  );
}
