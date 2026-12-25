import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { ArticleView, articleMetadata, redirectIfMoved } from "@/components/Articles";
import { getArticle } from "@/lib/articles";
import { getPost } from "@/lib/posts";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { formatDate, jsonLd, parseBody } from "@/lib/text";

// Dựng theo lượt xem: kho trang dựng sẵn chỉ đổi khi triển khai lại, mà bài vừa đăng hay vừa gỡ phải có hiệu lực trong vòng một phút (hạn của lớp đệm, lib/edge-cache.ts).
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; slug: string }> };

/** Bài có cấu trúc (trang quản trị) được ưu tiên; không có thì thử bài kiểu cũ của bảng `posts`. */
async function findNew(props: Props) {
  const { locale, slug } = await props.params;
  if (locale !== "vi") notFound(); // Bản tiếng Anh nằm ở /en/news.
  return getArticle("vi", slug);
}

async function find(props: Props) {
  const { slug } = await props.params;
  const post = await getPost(slug);
  if (post) return post;
  await redirectIfMoved("vi", slug);
  notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const article = await findNew(props);
  if (article) return articleMetadata(article);
  const p = await find(props);
  const path = `/vi/tin-tuc/${p.slug}`;
  const shared = pageMeta("vi", p.title, p.excerpt, { canonical: path });
  const cover = p.cover_url ? [{ url: p.cover_url, alt: p.cover_alt ?? p.title }] : undefined;
  return {
    ...shared,
    // Bài có ảnh bìa thì thẻ chia sẻ dùng ảnh bìa; không có thì dùng thẻ chung của trang.
    ...(cover && { twitter: { ...shared.twitter, images: cover.map((c) => c.url) } }),
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      locale: "vi_VN",
      url: path,
      title: p.title,
      description: p.excerpt,
      publishedTime: p.published_at,
      modifiedTime: p.updated_at,
      images: cover ?? shared.openGraph?.images,
    },
  };
}

export default async function PostPage(props: Props) {
  const article = await findNew(props);
  if (article) return <ArticleView article={article} />;
  const p = await find(props);
  const ld = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: p.title,
    description: p.excerpt,
    datePublished: p.published_at,
    dateModified: p.updated_at,
    author: { "@type": "Person", name: p.author },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    mainEntityOfPage: `${SITE_URL}/vi/tin-tuc/${p.slug}`,
    image: p.cover_url ?? undefined,
  };
  return (
    <article className="mx-auto max-w-2xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <Link href={`/vi/chuyen-muc/${p.category.slug}`} className="font-semibold text-red-700 hover:underline">
        {p.category.name}
      </Link>
      <h1 className="mt-2 text-3xl leading-tight font-bold sm:text-4xl">{p.title}</h1>
      <p className="mt-3 text-neutral-600">
        {p.author} · <time dateTime={p.published_at}>{formatDate(p.published_at)}</time>
      </p>
      {p.cover_url && (
        <Image
          src={p.cover_url}
          alt={p.cover_alt ?? ""}
          width={1280}
          height={720}
          sizes="(min-width: 672px) 672px, 100vw"
          priority
          className="mt-6 aspect-video w-full object-cover"
        />
      )}
      <p className="mt-6 text-xl leading-relaxed font-semibold">{p.excerpt}</p>
      {parseBody(p.body).map((b, i) =>
        b.type === "heading" ? (
          <h2 key={i} className="mt-8 text-2xl font-bold">
            {b.text}
          </h2>
        ) : (
          <p key={i} className="mt-4 text-lg leading-relaxed whitespace-pre-line">
            {b.text}
          </p>
        ),
      )}
    </article>
  );
}
