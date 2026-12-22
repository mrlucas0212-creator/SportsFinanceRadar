import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { leagueMetadata, LeagueView } from "@/components/Football";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Promise<Metadata> {
  return leagueMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <LeagueView locale="en" />;
}
