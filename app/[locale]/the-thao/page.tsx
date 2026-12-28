import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SportsHub, sportsMetadata } from "@/components/Sports";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export const generateStaticParams = () => [{ locale: "vi" }];

export const generateMetadata = (): Promise<Metadata> => sportsMetadata("vi");

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <SportsHub locale="vi" />;
}
