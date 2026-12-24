import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticlesIndex, articlesMetadata } from "@/components/Articles";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Metadata {
  return articlesMetadata("vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <ArticlesIndex locale="vi" />;
}
