import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CorrectionsView, correctionsMetadata } from "@/components/Corrections";

export const revalidate = 3600;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Metadata {
  return correctionsMetadata("vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <CorrectionsView locale="vi" />;
}
