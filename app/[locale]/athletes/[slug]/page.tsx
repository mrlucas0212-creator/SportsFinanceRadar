import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { athleteMetadata, athleteSlugs, AthleteView } from "@/components/Athletes";

// "7 ngày tới" đổi theo ngày, nên dựng lại mỗi giờ.
export const revalidate = 3600;
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "en" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export function generateStaticParams() {
  return athleteSlugs("en");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return athleteMetadata("en", await slugOf(props));
}

export default async function Page(props: Props) {
  return <AthleteView locale="en" slug={await slugOf(props)} />;
}
