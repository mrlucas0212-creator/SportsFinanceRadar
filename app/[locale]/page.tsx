import Link from "@/components/Link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeIndicators } from "@/components/Finance";
import { MyTeamCard } from "@/components/Football";
import { Home } from "@/components/Home";
import { PostList } from "@/components/PostList";
import { isLocale, localizedAlternates, t } from "@/lib/i18n";
import { getPosts } from "@/lib/posts";
import { siteLd } from "@/lib/schema";
import { searchPath } from "@/lib/search";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { jsonLd } from "@/lib/text";
import { NewsGrid } from "@/components/News";
import { getMatchFaces } from "@/lib/match-faces";
import { arrangeNews, NEWS_TEXT } from "@/lib/news-view";
import { ARTICLE_TEXT, articlePath } from "@/lib/article-view";
import { getArticles } from "@/lib/articles";
import { feedPath } from "@/lib/feed";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

/** Lúc dựng trang. */
const builtAt = () => Date.now();

async function find(props: Props) {
  const { locale } = await props.params;
  return isLocale(locale) ? locale : notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = await find(props);
  return {
    alternates: {
      ...localizedAlternates(locale),
      types: { "application/rss+xml": feedPath(locale) },
    },
  };
}

export default async function HomePage(props: Props) {
  const locale = await find(props);
  const [posts, articles] = await Promise.all([locale === "vi" ? getPosts() : [], getArticles(locale, 30)]);
  // Bài đáng đọc nhất lúc này đứng đầu, ba bài mới nhất theo sau.
  const latest = articles.slice(0, 5);
  const { faces } = await getMatchFaces(latest.map((a) => a.match_id));
  const { lead } = arrangeNews(latest, faces, builtAt());
  const shown = [...(lead ? [lead] : []), ...latest.filter((a) => a !== lead)].slice(0, 4);
  const previews = new Map(articles.flatMap((a) => (a.kind === "preview" && a.match_id !== null ? [[a.match_id, articlePath(locale, a.slug)] as const] : [])));
  const news = shown.length > 0 && (
    <section aria-labelledby="tin-moi" className="mt-10">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="tin-moi" className="text-xl font-bold">{NEWS_TEXT[locale].home}</h2>
        <Link href={articlePath(locale)} className="text-sm font-semibold underline underline-offset-3 hover:text-accent">{ARTICLE_TEXT[locale].all}</Link>
      </div>
      <NewsGrid items={shown} faces={faces} locale={locale} columns="sm:grid-cols-2 xl:grid-cols-4" />
    </section>
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteLd({ name: SITE_NAME, url: SITE_URL }, { locale, description: t(locale).description, logo: "/icons/icon-512.png", searchPath: searchPath(locale) })) }} />
      <h1 className="sr-only">{t(locale).homeTitle}</h1>
      <Home locale={locale} team={<MyTeamCard locale={locale} />} news={news} articles={previews} />
      <HomeIndicators locale={locale} />
      {/* Chưa có bài thì chưa hiện mục tin. */}
      {posts.length > 0 && (
        <section aria-labelledby="tin">
          <h2 id="tin" className="mb-6 text-2xl font-bold">
            {t(locale).latest}
          </h2>
          <PostList posts={posts} />
        </section>
      )}
    </>
  );
}
