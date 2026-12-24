import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuestionPage, questionMetadata, questionSlugs } from "@/components/Questions";

export const revalidate = 300;
type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return questionSlugs("en");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  return locale === "en" ? questionMetadata("en", slug) : notFound();
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  if (locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <QuestionPage locale="en" slug={slug} />;
}
