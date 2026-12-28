import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlesIndex, articlesMetadata, FILTER_PARAM } from "@/components/Articles";
import { PAGE_PARAM } from "@/lib/news-view";

// Dựng theo lượt xem: kho trang dựng sẵn chỉ đổi khi triển khai lại, mà bài vừa đăng hay vừa gỡ phải có hiệu lực trong vòng một phút (hạn của lớp đệm, lib/edge-cache.ts).
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  return articlesMetadata("en", query[PAGE_PARAM.en], query[FILTER_PARAM.en]);
}

export default async function Page({ params, searchParams }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  const query = await searchParams;
  const filter = query[FILTER_PARAM.en];
  return <ArticlesIndex locale="en" filter={typeof filter === "string" ? filter : null} page={query[PAGE_PARAM.en]} />;
}
