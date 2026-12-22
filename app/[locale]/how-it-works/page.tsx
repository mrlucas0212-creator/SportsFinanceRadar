import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MethodPage, methodMetadata } from "@/components/MethodPage";

export const revalidate = 3600;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return methodMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <MethodPage locale="en" />;
}
