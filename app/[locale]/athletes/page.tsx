import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AthleteList, athleteMetadata } from "@/components/Athletes";

export const revalidate = 86400;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Promise<Metadata> {
  return athleteMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <AthleteList locale="en" />;
}
