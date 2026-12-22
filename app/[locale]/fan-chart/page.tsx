import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fanMetadata, FanPage } from "@/components/FanPage";

export const revalidate = 86400;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return fanMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <FanPage locale="en" />;
}
