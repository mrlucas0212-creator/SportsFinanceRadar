import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthorView, authorMetadata } from "@/components/Articles";
import { PAGE_PARAM } from "@/lib/news-view";

// Dựng theo lượt xem: kho trang dựng sẵn chỉ đổi khi triển khai lại, mà bài vừa đăng hay vừa gỡ phải có hiệu lực trong vòng một phút (hạn của lớp đệm, lib/edge-cache.ts).
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function find(props: Props) {
  const { locale, slug } = await props.params;
  if (locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return slug;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return authorMetadata("en", await find(props), (await props.searchParams)[PAGE_PARAM.en]);
}

export default async function Page(props: Props) {
  return <AuthorView locale="en" slug={await find(props)} page={(await props.searchParams)[PAGE_PARAM.en]} />;
}
