import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FixturesView, fixturesMetadata } from "@/components/FixturesPage";
import { leagueSlugs } from "@/components/Football";
import { leagueBySlug } from "@/lib/leagues";

export const revalidate = 300;
export const dynamicParams = false; // Mỗi ngôn ngữ một đường dẫn riêng, và chỉ các giải đã có dữ liệu.
type Props = { params: Promise<{ locale: string; league: string }> };

const find = async ({ params }: Props) => {
  const { locale, league } = await params;
  return (locale === "en" ? leagueBySlug("en", league)?.key : undefined) ?? notFound();
};

export const generateStaticParams = () => leagueSlugs("en");
export const generateMetadata = async (props: Props): Promise<Metadata> => fixturesMetadata("en", await find(props));

export default async function Page(props: Props) {
  return <FixturesView locale="en" leagueKey={await find(props)} />;
}
