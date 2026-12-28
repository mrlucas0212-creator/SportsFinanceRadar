import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SportLeaguePage, sportLeagueMetadata, sportLeagueParams } from "@/components/Sports";

export const revalidate = 300;
export const dynamicParams = false;
type Props = { params: Promise<{ locale: string; sport: string; league: string }> };

export const generateStaticParams = async () => (await sportLeagueParams("en")).map((p) => ({ locale: "en", ...p }));

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => { const p = await params; return sportLeagueMetadata("en", p.sport, p.league); };

export default async function Page({ params }: Props) {
  const { locale, sport, league } = await params;
  if (locale !== "en") notFound();
  return <SportLeaguePage locale="en" slug={sport} league={league} />;
}
