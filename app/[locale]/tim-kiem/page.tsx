import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SearchPage, searchMetadata } from "@/components/SearchPage";

export const revalidate = 3600;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Metadata {
  return searchMetadata("vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <SearchPage locale="vi" />;
}
