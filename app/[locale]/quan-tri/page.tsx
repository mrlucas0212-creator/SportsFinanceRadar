import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Admin } from "@/components/admin/Admin";
import { previewArticle } from "@/components/admin/preview-action";
import { CUP_NAME } from "@/lib/cup-view";
import { getLeagues } from "@/lib/football";
import { leaguePath, teamPath } from "@/lib/football-view";
import { getIndicators } from "@/lib/indicators";
import { financePath } from "@/lib/indicator-view";
import { glossaryPath, TERMS } from "@/lib/glossary";
import { LOCALES, type Locale } from "@/lib/i18n";
import type { LinkTarget } from "@/lib/admin/weave";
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
  const [leagues, indicators] = await Promise.all([getLeagues(), getIndicators()]);
  // Tên riêng được phép trong bài: giải, đội (tên đầy đủ, tên ngắn), thuật ngữ.
  const names = [...new Set([CUP_NAME, ...leagues.flatMap((l) => [leagueInfo(l.key).name.vi, leagueInfo(l.key).name.en, ...l.teams.flatMap((t) => [t.name, t.short_name])]), ...TERMS.flatMap((t) => [t.vi.term, t.en.term])])];
  // Trang mà bài có thể dẫn tới, theo từng ngôn ngữ; `phrases` là các cách bài thường gọi trang đó.
  const targets = Object.fromEntries(LOCALES.map((locale): [Locale, LinkTarget[]] => {
    const vi = locale === "vi", seen = new Set<string>();
    return [locale, [
      ...leagues.flatMap((l) => l.teams.map((t): LinkTarget => ({ phrases: [...new Set([t.short_name, t.name])], href: teamPath(locale, t.slug), what: vi ? `đội, ${leagueInfo(l.key).name.vi}` : `team, ${leagueInfo(l.key).name.en}` }))),
      ...leagues.map((l): LinkTarget => ({ phrases: [leagueInfo(l.key).name[locale]], href: leaguePath(locale, l.key), what: vi ? "trang giải" : "league page" })),
      ...TERMS.map((t): LinkTarget => ({ phrases: [t[locale].term], href: glossaryPath(locale, t), what: vi ? "thuật ngữ" : "glossary" })),
      ...indicators.map(({ indicator: i }): LinkTarget => ({ phrases: [vi ? i.name_vi : i.name_en], href: financePath(locale, i), what: vi ? "chỉ số tài chính" : "indicator" })),
    ].filter((t) => !seen.has(t.href) && seen.add(t.href))];
  })) as Record<Locale, LinkTarget[]>;
  const charts = indicators.filter((x) => x.points.length > 1).map(({ indicator: i }) => ({ slug: i.slug_en, vi: i.name_vi, en: i.name_en }));
  // Hàm xem trước phải đi từ trang này xuống: có vậy các thành phần phía trình duyệt của trang bài mới nằm trong gói của trang quản trị.
  return <div className="admin-root"><Admin url={url} anonKey={anonKey} names={names} targets={targets} charts={charts} previewArticle={previewArticle} /></div>;
}
