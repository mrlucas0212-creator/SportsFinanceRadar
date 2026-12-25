import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { entryMetadata, KnowledgeView } from "@/components/Knowledge";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; slug: string }> };

async function slugOf({ params }: Props) {
  const { locale, slug } = await params;
  return locale === "vi" ? slug : notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return entryMetadata("vi", await slugOf(props));
}

export default async function Page(props: Props) {
  return <KnowledgeView locale="vi" slug={await slugOf(props)} />;
}
