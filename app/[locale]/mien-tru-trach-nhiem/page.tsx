import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InfoPage, infoMetadata } from "@/components/InfoPage";

export const revalidate = 86400;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Metadata {
  return infoMetadata("disclaimer", "vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <InfoPage page="disclaimer" locale="vi" />;
}
