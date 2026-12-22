import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { termMetadata, termSlugs, TermView } from "@/components/Glossary";

export const dynamicParams = false; // Thuật ngữ nằm trong mã nguồn: đường dẫn lạ là 404.
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "en" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export function generateStaticParams() {
  return termSlugs("en");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return termMetadata("en", await slugOf(props));
}

export default async function Page(props: Props) {
  return <TermView locale="en" slug={await slugOf(props)} />;
}
