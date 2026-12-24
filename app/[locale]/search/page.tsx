import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SearchPage, searchMetadata } from "@/components/SearchPage";

export const revalidate = 3600;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return searchMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <SearchPage locale="en" />;
}
