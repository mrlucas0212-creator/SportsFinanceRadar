import type { Metadata } from "next";
import { Barlow, Be_Vietnam_Pro, Newsreader, Space_Grotesk } from "next/font/google";
import Link from "@/components/Link";
import { StaleNotice } from "@/components/StaleNotice";
import { feedPath } from "@/lib/feed";
import type { ReactNode } from "react";
import { athletePath, athleteText } from "@/lib/athlete-text";
import { fanPath, fanText } from "@/lib/fan-text";
import { INFO_PAGES, MEASURING, infoPath, infoText } from "@/lib/info-text";
import { glossaryPath, glossaryText } from "@/lib/glossary";
import { getKnowledge } from "@/lib/kb";
import { KB_TEXT, kbPath } from "@/lib/kb-view";
import { methodPath, methodText } from "@/lib/method-text";
import { scoreboardPath, scoreboardText } from "@/lib/scoreboard-view";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { INDEX_PATH } from "@/lib/index-view";
import { getNavFacts } from "@/lib/football";
import { social } from "@/lib/social";
import { footballText } from "@/lib/football-text";
import { isFeatured, leagueInfo, leaguePath, LEAGUES } from "@/lib/leagues";
import { DEFAULT_LOCALE, isLocale, LOCALES, t } from "@/lib/i18n";
import { financePath } from "@/lib/indicator-view";
import { getCategories, getPosts, isIndexable, isSample } from "@/lib/posts";
import { SITE_NAME, SITE_SHORT, SITE_URL } from "@/lib/site";
import { Logo } from "@/components/Logo";
import { BottomNav, type NavItem } from "@/components/BottomNav";
import { LangLink } from "@/components/LangLink";
import { searchPath, SEARCH_TEXT } from "@/lib/search";
import { ARTICLE_TEXT, articlePath } from "@/lib/article-view";
import { QUESTION_TEXT, questionPath } from "@/lib/question-view";
import { remember } from "@/lib/remember";
import { getArticles } from "@/lib/articles";
import { ThemeToggle } from "@/components/ThemeToggle";
import { THEME_KEY } from "@/lib/theme";
import "../globals.css";

const font = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "600", "700"], variable: "--font-be-vietnam" });

// Phông tiêu đề: Newsreader cho chế độ sáng, Space Grotesk cho chế độ tối. Tệp phông do trang tự phục vụ.
// Barlow SemiBold: phông của tên thương hiệu theo bộ nhận diện Arena. Chỉ dùng cho dòng chữ dưới logo.
const barlow = Barlow({ subsets: ["latin"], weight: ["600"], variable: "--font-barlow" });
const newsreader = Newsreader({ subsets: ["vietnamese", "latin"], weight: ["600"], variable: "--font-newsreader" });
const grotesk = Space_Grotesk({ subsets: ["vietnamese", "latin"], weight: ["600"], variable: "--font-space-grotesk" });
// Chạy trước khi vẽ trang để không nháy sai chế độ. Chỉ đọc lựa chọn đã lưu.
const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

/** Mã công khai của Cloudflare Web Analytics (nằm trong HTML của mọi trang, không phải bí mật). Chỉ nhận đúng dạng 32 ký tự hex. */
const BEACON = MEASURING ? process.env.NEXT_PUBLIC_CF_BEACON_TOKEN : null;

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

/**
 * Dữ liệu của khung trang, nhớ 10 phút: khung chạy ở mọi lượt xem của trang dựng theo yêu cầu (tin, bài viết, tác giả), mà các mục này
 * gần như không đổi. Workers chỉ mở được 6 kết nối cùng lúc, nên bảy lượt hỏi của khung từng bắt nội dung bài phải xếp hàng.
 */
const frameData = remember(600_000, async (locale: string) => {
  const vi = locale === "vi";
  const [allCategories, posts, facts, articles] = await Promise.all([vi ? getCategories() : [], vi ? getPosts() : [], getNavFacts(), vi ? [] : getArticles("en", 1)]);
  return { allCategories, posts, facts, articles };
});

export default async function RootLayout({ children, params }: Props) {
  const locale = await resolveLocale(params);
  const text = t(locale);
  // Bài viết và chuyên mục hiện chỉ có tiếng Việt.
  const { allCategories, posts, facts, articles } = await frameData(locale);
  const hasKnowledge = (await getKnowledge(locale)).length > 0; // Nhớ một phút; trang còn trống thì chưa dẫn tới.
  const leagues = LEAGUES.filter((l) => facts.leagues.has(l.key));
  const cup = facts.leagues.has("champions-league");
  const europe = facts.index;
  // Chuyên mục chưa có bài thì chưa hiện trên thanh điều hướng: bấm vào chỉ thấy trang trống.
  const categories = allCategories.filter((c) => posts.some((p) => p.category.slug === c.slug));
  const nav = SEARCH_TEXT[locale].nav;
  // Thanh đáy trên điện thoại: năm nơi hay dùng nhất. Mọi thứ còn lại nằm ở trang Tìm (biểu tượng ở đầu trang).
  // Mục Tin tức luôn hiện ở bản tiếng Việt: khung trang được dựng sẵn, chờ có bài mới hiện thì bài đăng xong vài giờ sau mới có lối vào.
  const news = locale === "vi" || articles.length > 0;
  const bottom: NavItem[] = [
    { href: `/${locale}`, label: nav.home, icon: "home" },
    news ? { href: articlePath(locale), label: nav.news, icon: "news", match: [articlePath(locale)] } : { href: searchPath(locale), label: nav.search, icon: "search" },
    ...(europe ? [{ href: INDEX_PATH(locale), label: nav.index, icon: "index" as const }] : []),
    { href: financePath(locale), label: nav.finance, icon: "finance", match: [financePath(locale)] },
    { href: scoreboardPath(locale), label: nav.score, icon: "score" },
  ];
  const searchIcon = (
    <Link href={searchPath(locale)} aria-label={SEARCH_TEXT[locale].title} title={SEARCH_TEXT[locale].title} className="grid size-11 place-items-center rounded-full hover:bg-neutral-100">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M15.5 15.5 20 20" />
      </svg>
    </Link>
  );
  return (
    <html lang={locale} className={`${font.variable} ${newsreader.variable} ${grotesk.variable} ${barlow.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-white font-sans text-neutral-900 antialiased">
        {isSample && (
          <p className="bg-amber-100 px-4 py-2 text-center text-sm">{text.sampleNotice}</p>
        )}
        <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur md:static">
          <div className="mx-auto flex max-w-6xl items-center gap-x-8 gap-y-2 px-4 py-1.5 md:flex-wrap md:py-4">
            {/* Theo bộ nhận diện Arena: dấu hiệu ở trên, dưới chỉ có dòng nhỏ "Sports Finance". Tên đầy đủ nằm ở nhãn và tiêu đề trang. */}
            <Link href={`/${locale}`} aria-label={SITE_NAME} className="flex min-h-11 flex-col items-center justify-center gap-0.5">
              <Logo size={30} />
              <span aria-hidden="true" className="text-[11px] leading-none font-semibold whitespace-nowrap text-neutral-900 [font-family:var(--font-barlow),sans-serif] md:text-xs">{SITE_SHORT}</span>
            </Link>
            <nav aria-label={text.categories} className="hidden flex-wrap gap-x-5 md:flex">
              {news && (
                <Link href={articlePath(locale)} className="py-1 font-semibold hover:text-red-700">
                  {ARTICLE_TEXT[locale].title}
                </Link>
              )}
              {categories.map((c) => (
                <Link key={c.slug} href={`/vi/chuyen-muc/${c.slug}`} className="py-1 font-semibold hover:text-red-700">
                  {c.name}
                </Link>
              ))}
              {facts.leagues.size > 0 && (
                <Link href={questionPath(locale)} className="py-1 font-semibold hover:text-red-700">
                  {QUESTION_TEXT[locale].nav}
                </Link>
              )}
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
            <nav aria-label={text.language} className="ml-auto flex items-center gap-x-1 md:gap-x-3">
              {LOCALES.map((l) => (
                <LangLink key={l} lang={l} current={l === locale}>
                  {l}
                </LangLink>
              ))}
              {searchIcon}
              <ThemeToggle label={text.theme} />
            </nav>
          </div>
          {leagues.length > 0 && (
            <nav aria-label={footballText(locale).allLeagues} className="league-strip mx-auto flex max-w-6xl gap-x-5 overflow-x-auto whitespace-nowrap px-4 text-sm md:flex-wrap md:pb-3">
              {/* Menu chính ẩn trên điện thoại và thanh dưới đã đủ năm mục, nên Dự báo đứng đầu dải này. */}
              <Link href={questionPath(locale)} className="flex min-h-11 shrink-0 items-center font-bold text-accent hover:text-red-700 md:hidden">
                {QUESTION_TEXT[locale].nav}
              </Link>
              {leagues.filter((l) => isFeatured(l.key)).map((l) => (
                <Link key={l.key} href={leaguePath(locale, l.key)} className="flex min-h-11 shrink-0 items-center font-semibold text-neutral-700 hover:text-red-700 md:min-h-0 md:py-1">
                  {leagueInfo(l.key).name[locale]}
                </Link>
              ))}
              {cup && (
                <Link href={CUP_PATH(locale)} className="flex min-h-11 shrink-0 items-center font-semibold text-neutral-700 hover:text-red-700 md:min-h-0 md:py-1">
                  {CUP_NAME}
                </Link>
              )}
              {europe && (
                <Link href={INDEX_PATH(locale)} className="flex min-h-11 shrink-0 items-center font-semibold text-neutral-700 hover:text-red-700 md:min-h-0 md:py-1">
                  Radar Index
                </Link>
              )}
            </nav>
          )}
        </header>
        <StaleNotice builtAt={process.env.NEXT_PUBLIC_BUILT_AT ?? ""} locale={locale} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-neutral-200 px-4 pb-24 pt-6 text-center text-sm text-neutral-600 md:pb-6">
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
          {hasKnowledge && (
            <>
              {" · "}
              <Link href={kbPath(locale)} className="hover:underline">
                {KB_TEXT[locale].title}
              </Link>
            </>
          )}
          {INFO_PAGES.map((page) => (
            <span key={page}>
              {" · "}
              <Link href={infoPath(page, locale)} className="hover:underline">
                {infoText(page, locale).link}
              </Link>
            </span>
          ))}
          {" · "}
          <a href={feedPath(locale)} className="hover:underline">
            RSS
          </a>
        </footer>
        <BottomNav items={bottom} label={nav.label} />
        {/* Đếm lượt xem bằng Cloudflare Web Analytics: không cookie, không lưu gì trên máy người đọc. Chỉ bật khi đã khai mã (biến CF_BEACON_TOKEN của kho mã); trang quyền riêng tư nói rõ. */}
        {BEACON && <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: BEACON })} />}
      </body>
    </html>
  );
}
