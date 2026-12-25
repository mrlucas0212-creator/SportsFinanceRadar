import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KnowledgeList, knowledgeMetadata } from "@/components/Knowledge";

// Dựng theo lượt xem: mục vừa đăng hay vừa gỡ trong trang quản trị phải có hiệu lực mà không cần triển khai lại.
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string }> };

export function generateMetadata(): Promise<Metadata> {
  return knowledgeMetadata("en");
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return <KnowledgeList locale="en" />;
}
