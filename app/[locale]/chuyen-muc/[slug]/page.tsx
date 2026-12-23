import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostList } from "@/components/PostList";
import { getCategories, getPosts } from "@/lib/posts";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string; slug: string }> };

async function find(props: Props) {
  const { locale, slug } = await props.params;
  if (locale !== "vi") notFound(); // Chuyên mục hiện chỉ có tiếng Việt.
  return (await getCategories()).find((c) => c.slug === slug) ?? notFound();
}

export async function generateStaticParams() {
  return (await getCategories()).map(({ slug }) => ({ locale: "vi", slug }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const c = await find(props);
  return pageMeta("vi", c.name, c.description, { canonical: `/vi/chuyen-muc/${c.slug}` });
}

export default async function CategoryPage(props: Props) {
  const c = await find(props);
  return (
    <>
      <h1 className="text-3xl font-bold">{c.name}</h1>
      <p className="mt-2 mb-8 text-neutral-700">{c.description}</p>
      <PostList posts={await getPosts({ category: c.slug })} />
    </>
  );
}
