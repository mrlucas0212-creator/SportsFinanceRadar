import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuestionsIndex, questionsMetadata } from "@/components/Questions";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "en" }];
}

export function generateMetadata(): Metadata {
  return questionsMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <QuestionsIndex locale="en" />;
}
