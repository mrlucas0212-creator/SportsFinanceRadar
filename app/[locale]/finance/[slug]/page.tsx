import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { indicatorMetadata, indicatorSlugs, IndicatorView } from "@/components/Finance";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "en" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export function generateStaticParams() {
  return indicatorSlugs("en");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return indicatorMetadata("en", await slugOf(props));
}

export default async function IndicatorPage(props: Props) {
  return <IndicatorView locale="en" slug={await slugOf(props)} />;
}
