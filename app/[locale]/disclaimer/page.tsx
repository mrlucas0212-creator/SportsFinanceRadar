import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InfoPage, infoMetadata } from "@/components/InfoPage";

export const revalidate = 86400;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return infoMetadata("disclaimer", "en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <InfoPage page="disclaimer" locale="en" />;
}
