import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlesIndex, articlesMetadata, FILTER_PARAM } from "@/components/Articles";

// Dựng theo lượt xem: kho trang dựng sẵn chỉ đổi khi triển khai lại, mà bài vừa đăng hay vừa gỡ phải có hiệu lực trong vòng một phút (hạn của lớp đệm, lib/edge-cache.ts).
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };


export function generateMetadata(): Metadata {
  return articlesMetadata("en");
}

export default async function Page({ params, searchParams }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  const filter = (await searchParams)[FILTER_PARAM.en];
  return <ArticlesIndex locale="en" filter={typeof filter === "string" ? filter : null} />;
}
