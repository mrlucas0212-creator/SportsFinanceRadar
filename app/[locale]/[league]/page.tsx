import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { leagueMetadata, leagueSlugs, LeagueView } from "@/components/Football";
import { isLocale, LOCALES } from "@/lib/i18n";
import { leagueBySlug } from "@/lib/leagues";

export const revalidate = 300;
export const dynamicParams = false; // Chỉ các giải đã có dữ liệu lúc dựng trang; đường dẫn khác là 404.
type Props = { params: Promise<{ locale: string; league: string }> };

async function find({ params }: Props) {
  const { locale, league } = await params;
  const info = isLocale(locale) ? leagueBySlug(locale, league) : undefined;
  return info && isLocale(locale) ? { locale, key: info.key } : notFound();
}

export async function generateStaticParams() {
  return (await Promise.all(LOCALES.map(leagueSlugs))).flat();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, key } = await find(props);
  return leagueMetadata(locale, key);
}

export default async function Page(props: Props) {
  const { locale, key } = await find(props);
  return <LeagueView locale={locale} leagueKey={key} />;
}
