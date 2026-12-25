import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Admin } from "@/components/admin/Admin";
import { previewArticle } from "@/components/admin/preview-action";
import { CUP_NAME } from "@/lib/cup-view";
import { getLeagues } from "@/lib/football";
import { TERMS } from "@/lib/glossary";
import { leagueInfo } from "@/lib/leagues";

// Trang nội bộ: không vào chỉ mục, không nằm trong sitemap, không có bản tiếng Anh.
export const metadata: Metadata = { title: "Quản trị", robots: { index: false, follow: false } };
export const revalidate = 3600;
type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return [{ locale: "vi" }];
}

export default async function Page({ params }: Props) {
  if ((await params).locale !== "vi") notFound();
  // Khoá `anon` là khoá công khai của Supabase: nó vốn được gửi tới trình duyệt, quyền do RLS và các hàm trong CSDL quyết định.
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) return <p>Trang quản trị cần nối Supabase.</p>;
  const leagues = await getLeagues();
  // Tên riêng được phép trong bài: giải, đội (tên đầy đủ, tên ngắn), thuật ngữ.
  const names = [...new Set([CUP_NAME, ...leagues.flatMap((l) => [leagueInfo(l.key).name.vi, leagueInfo(l.key).name.en, ...l.teams.flatMap((t) => [t.name, t.short_name])]), ...TERMS.flatMap((t) => [t.vi.term, t.en.term])])];
  // Hàm xem trước phải đi từ trang này xuống: có vậy các thành phần phía trình duyệt của trang bài mới nằm trong gói của trang quản trị.
  return <div className="admin-root"><Admin url={url} anonKey={anonKey} names={names} previewArticle={previewArticle} /></div>;
}
