import Image from "next/image";
import Link from "@/components/Link";
import { formatDate } from "@/lib/text";
import type { PostSummary } from "@/lib/types";

export function PostList({ posts }: { posts: PostSummary[] }) {
  if (posts.length === 0) return <p className="py-12 text-neutral-600">Chưa có bài viết nào.</p>;
  return (
    <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <li key={p.slug} className="border-t-2 border-neutral-900 pt-4">
          {p.cover_url && (
            <Image
              src={p.cover_url}
              alt={p.cover_alt ?? ""}
              width={640}
              height={360}
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="mb-3 aspect-video w-full object-cover"
            />
          )}
          <Link href={`/vi/chuyen-muc/${p.category.slug}`} className="text-sm font-semibold text-red-700 hover:underline">
            {p.category.name}
          </Link>
          <h2 className="mt-1 text-xl leading-snug font-bold">
            <Link href={`/vi/tin-tuc/${p.slug}`} className="hover:underline">
              {p.title}
            </Link>
          </h2>
          <p className="mt-2 text-neutral-700">{p.excerpt}</p>
          <time dateTime={p.published_at} className="mt-2 block text-sm text-neutral-600">
            {formatDate(p.published_at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
