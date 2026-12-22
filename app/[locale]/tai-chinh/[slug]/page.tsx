import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { indicatorMetadata, indicatorSlugs, IndicatorView } from "@/components/Finance";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "vi" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export function generateStaticParams() {
  return indicatorSlugs("vi");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return indicatorMetadata("vi", await slugOf(props));
}

export default async function IndicatorPage(props: Props) {
  return <IndicatorView locale="vi" slug={await slugOf(props)} />;
}
