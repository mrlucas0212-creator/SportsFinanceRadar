import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { teamMetadata, teamSlugs, TeamView } from "@/components/Football";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "en" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export function generateStaticParams() {
  return teamSlugs("en");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return teamMetadata("en", await slugOf(props));
}

export default async function Page(props: Props) {
  return <TeamView locale="en" slug={await slugOf(props)} />;
}
