import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlesIndex, articlesMetadata } from "@/components/Articles";

// Dựng theo lượt xem: kho trang dựng sẵn chỉ đổi khi triển khai lại, mà bài vừa đăng hay vừa gỡ phải có hiệu lực ngay.
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };


export function generateMetadata(): Metadata {
  return articlesMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <ArticlesIndex locale="en" />;
}
