import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeIndicators } from "@/components/Finance";
import { MyTeamCard } from "@/components/Football";
import { Home } from "@/components/Home";
import { PostList } from "@/components/PostList";
import { isLocale, localizedAlternates, t } from "@/lib/i18n";
import { getPosts } from "@/lib/posts";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

async function find(props: Props) {
  const { locale } = await props.params;
  return isLocale(locale) ? locale : notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = await find(props);
  return {
    alternates: {
      ...localizedAlternates(locale),
      ...(locale === "vi" && { types: { "application/rss+xml": "/rss.xml" } }),
    },
  };
}

export default async function HomePage(props: Props) {
  const locale = await find(props);
  const posts = locale === "vi" ? await getPosts() : [];
  return (
    <>
      <h1 className="mb-8 text-3xl font-bold">{t(locale).homeTitle}</h1>
      <MyTeamCard locale={locale} />
      <Home locale={locale} />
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
