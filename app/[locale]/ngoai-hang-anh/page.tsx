import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { leagueMetadata, LeagueView } from "@/components/Football";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export function generateMetadata(): Promise<Metadata> {
  return leagueMetadata("vi");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <LeagueView locale="vi" />;
}
