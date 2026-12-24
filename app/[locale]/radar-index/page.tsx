import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EuropeIndexView, indexMetadata } from "@/components/EuropeIndex";
import { isLocale, LOCALES } from "@/lib/i18n";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? indexMetadata(locale) : notFound();
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  return isLocale(locale) ? <EuropeIndexView locale={locale} /> : notFound();
}
