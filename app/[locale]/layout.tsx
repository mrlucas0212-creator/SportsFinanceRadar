import type { Metadata } from "next";
import { Be_Vietnam_Pro, Newsreader, Space_Grotesk } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { athletePath, athleteText } from "@/lib/athlete-text";
import { fanPath, fanText } from "@/lib/fan-text";
import { INFO_PAGES, infoPath, infoText } from "@/lib/info-text";
import { glossaryPath, glossaryText } from "@/lib/glossary";
import { methodPath, methodText } from "@/lib/method-text";
import { scoreboardPath, scoreboardText } from "@/lib/scoreboard-view";
import { hasEuropeIndex } from "@/components/EuropeIndex";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { INDEX_PATH } from "@/lib/index-view";
import { getChampionsLeague, getLeagues } from "@/lib/football";
import { social } from "@/lib/social";
import { footballText } from "@/lib/football-text";
import { leagueInfo, leaguePath } from "@/lib/leagues";
import { DEFAULT_LOCALE, isLocale, LOCALES, t } from "@/lib/i18n";
import { financePath } from "@/lib/indicator-view";
import { getCategories, getPosts, isIndexable, isSample } from "@/lib/posts";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { ThemeToggle } from "@/components/ThemeToggle";
import { THEME_KEY } from "@/lib/theme";
import "../globals.css";

const font = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "600", "700"], variable: "--font-be-vietnam" });

// Phông tiêu đề: Newsreader cho chế độ sáng, Space Grotesk cho chế độ tối. Tệp phông do trang tự phục vụ.
const newsreader = Newsreader({ subsets: ["vietnamese", "latin"], weight: ["600"], variable: "--font-newsreader" });
const grotesk = Space_Grotesk({ subsets: ["vietnamese", "latin"], weight: ["600"], variable: "--font-space-grotesk" });
// Chạy trước khi vẽ trang để không nháy sai chế độ. Chỉ đọc lựa chọn đã lưu.
const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

export const revalidate = 300;

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/** Ngôn ngữ lạ: trang con trả 404, khung vẫn hiện bằng ngôn ngữ mặc định. */
async function resolveLocale(params: Props["params"]) {
  const { locale } = await params;
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const text = t(locale);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${SITE_NAME} – ${text.tagline}`, template: `%s | ${SITE_NAME}` },
    description: text.description,
    // Biểu tượng khi người đọc thêm trang vào màn hình chính; tệp khai báo ở app/manifest.ts.
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
    // Trang nào không khai báo riêng thì dùng thẻ ảnh chung của trang.
    ...social(locale, { title: `${SITE_NAME} – ${text.tagline}`, description: text.description, path: `/${locale}` }),
    // Khi mở cho công cụ tìm kiếm: cho phép ảnh xem trước cỡ lớn và đoạn trích dài (Google Discover cần).
    robots: isIndexable ? { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } : { index: false, follow: false },
  };
}

export default async function RootLayout({ children, params }: Props) {
  const locale = await resolveLocale(params);
  const text = t(locale);
  // Bài viết và chuyên mục hiện chỉ có tiếng Việt.
  const [allCategories, posts, leagues, cup, europe] = await Promise.all([locale === "vi" ? getCategories() : [], locale === "vi" ? getPosts() : [], getLeagues(), getChampionsLeague(), hasEuropeIndex()]);
  // Chuyên mục chưa có bài thì chưa hiện trên thanh điều hướng: bấm vào chỉ thấy trang trống.
  const categories = allCategories.filter((c) => posts.some((p) => p.category.slug === c.slug));
  return (
    <html lang={locale} className={`${font.variable} ${newsreader.variable} ${grotesk.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-white font-sans text-neutral-900 antialiased">
        {isSample && (
          <p className="bg-amber-100 px-4 py-2 text-center text-sm">{text.sampleNotice}</p>
        )}
        <header className="border-b border-neutral-200">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-4">
            <Link href={`/${locale}`} className="text-2xl font-bold">
              {SITE_NAME}
            </Link>
            <nav aria-label={text.categories} className="flex flex-wrap gap-x-5">
              {categories.map((c) => (
                <Link key={c.slug} href={`/vi/chuyen-muc/${c.slug}`} className="py-1 font-semibold hover:text-red-700">
                  {c.name}
                </Link>
              ))}
              <Link href={financePath(locale)} className="py-1 font-semibold hover:text-red-700">
                {text.finance.title}
              </Link>
              <Link href={athletePath(locale)} className="py-1 font-semibold hover:text-red-700">
                {athleteText(locale).title}
              </Link>
              <Link href={fanPath(locale)} className="py-1 font-semibold hover:text-red-700">
                {fanText(locale).title}
              </Link>
            </nav>
            <nav aria-label={text.language} className="ml-auto flex items-center gap-x-3">
              {LOCALES.map((l) => (
                <Link
                  key={l}
                  href={`/${l}`}
                  hrefLang={l}
                  aria-current={l === locale ? "true" : undefined}
                  className="px-1 py-1 font-semibold uppercase hover:text-red-700 aria-[current]:underline"
                >
                  {l}
                </Link>
              ))}
              <ThemeToggle label={text.theme} />
            </nav>
          </div>
          {leagues.length > 0 && (
            <nav aria-label={footballText(locale).allLeagues} className="mx-auto flex max-w-6xl flex-wrap gap-x-5 px-4 pb-3 text-sm">
              {leagues.map((l) => (
                <Link key={l.key} href={leaguePath(locale, l.key)} className="py-1 font-semibold text-neutral-700 hover:text-red-700">
                  {leagueInfo(l.key).name[locale]}
                </Link>
              ))}
              {cup && (
                <Link href={CUP_PATH(locale)} className="py-1 font-semibold text-neutral-700 hover:text-red-700">
                  {CUP_NAME}
                </Link>
              )}
              {europe && (
                <Link href={INDEX_PATH(locale)} className="py-1 font-semibold text-neutral-700 hover:text-red-700">
                  Lucas Index
                </Link>
              )}
            </nav>
          )}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-neutral-200 px-4 py-6 text-center text-sm text-neutral-600">
          {SITE_NAME}
          {" · "}
          <Link href={methodPath(locale)} className="hover:underline">
            {methodText(locale).link}
          </Link>
          {" · "}
          <Link href={scoreboardPath(locale)} className="hover:underline">
            {scoreboardText(locale).title}
          </Link>
          {" · "}
          <Link href={glossaryPath(locale)} className="hover:underline">
            {glossaryText(locale).title}
          </Link>
          {INFO_PAGES.map((page) => (
            <span key={page}>
              {" · "}
              <Link href={infoPath(page, locale)} className="hover:underline">
                {infoText(page, locale).link}
              </Link>
            </span>
          ))}
          {locale === "vi" && (
            <>
              {" · "}
              <a href="/rss.xml" className="hover:underline">
                RSS
              </a>
            </>
          )}
        </footer>
      </body>
    </html>
  );
}
