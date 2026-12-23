import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChampionsLeagueView, cupMetadata } from "@/components/ChampionsLeague";
import { isLocale, LOCALES } from "@/lib/i18n";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? cupMetadata(locale) : notFound();
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  return isLocale(locale) ? <ChampionsLeagueView locale={locale} /> : notFound();
}
