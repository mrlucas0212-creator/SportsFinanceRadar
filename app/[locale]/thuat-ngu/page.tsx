import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GlossaryList, glossaryMetadata } from "@/components/Glossary";

type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Metadata {
  return glossaryMetadata("vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <GlossaryList locale="vi" />;
}
