import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fanMetadata, FanPage } from "@/components/FanPage";

export const revalidate = 86400;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Metadata {
  return fanMetadata("vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <FanPage locale="vi" />;
}
