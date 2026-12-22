import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GlossaryList, glossaryMetadata } from "@/components/Glossary";

type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return glossaryMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <GlossaryList locale="en" />;
}
