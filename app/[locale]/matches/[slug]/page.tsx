import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { matchMetadata, matchSlugs, MatchView } from "@/components/MatchPage";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "en" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export function generateStaticParams() {
  return matchSlugs("en");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return matchMetadata("en", await slugOf(props));
}

export default async function Page(props: Props) {
  return <MatchView locale="en" slug={await slugOf(props)} />;
}
