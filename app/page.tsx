import type { Metadata } from "next";
import { PostList } from "@/components/PostList";
import { getPosts } from "@/lib/posts";

export const revalidate = 300;
export const metadata: Metadata = {
  alternates: { canonical: "/", types: { "application/rss+xml": "/rss.xml" } },
};

export default async function HomePage() {
  return (
    <>
      <h1 className="mb-8 text-3xl font-bold">Tin tức thể thao mới nhất</h1>
      <PostList posts={await getPosts()} />
    </>
  );
}
