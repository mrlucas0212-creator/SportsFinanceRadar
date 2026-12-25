import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleView, articleMetadata, findArticle } from "@/components/Articles";

// Dựng theo lượt xem: kho trang dựng sẵn chỉ đổi khi triển khai lại, mà bài vừa đăng hay vừa gỡ phải có hiệu lực trong vòng một phút (hạn của lớp đệm, lib/edge-cache.ts).
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ locale: string; slug: string }> };

async function find(props: Props) {
  const { locale, slug } = await props.params;
  if (locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return slug;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return articleMetadata(await findArticle("en", await find(props)));
}

export default async function Page(props: Props) {
  return <ArticleView article={await findArticle("en", await find(props))} />;
}
