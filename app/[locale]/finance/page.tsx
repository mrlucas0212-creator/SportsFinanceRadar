import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FinanceList, financeMetadata } from "@/components/Finance";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return financeMetadata("en");
}

export default async function FinancePage({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <FinanceList locale="en" />;
}
