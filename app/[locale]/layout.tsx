import type { Metadata, Viewport } from "next";
import { Barlow, Be_Vietnam_Pro, Space_Grotesk } from "next/font/google";
import Link from "@/components/Link";
import { StaleNotice } from "@/components/StaleNotice";
import { feedPath } from "@/lib/feed";
import type { ReactNode } from "react";
import { INFO_PAGES, MEASURING, infoPath, infoText } from "@/lib/info-text";
import { glossaryPath, glossaryText } from "@/lib/glossary";
import { getKnowledge } from "@/lib/kb";
import { KB_TEXT, kbPath } from "@/lib/kb-view";
import { methodPath, methodText } from "@/lib/method-text";
import { scoreboardPath, scoreboardText } from "@/lib/scoreboard-view";
import { getNavFacts } from "@/lib/football";
import { getSportLeagues } from "@/lib/sports-data";
import { social } from "@/lib/social";
import { DEFAULT_LOCALE, isLocale, LOCALES, t } from "@/lib/i18n";
import { getCategories, getPosts, isIndexable, isSample } from "@/lib/posts";
import { SITE_NAME, SITE_SHORT, SITE_URL } from "@/lib/site";
import { Logo } from "@/components/Logo";
import { BottomNav } from "@/components/BottomNav";
import { HeaderSearch } from "@/components/HeaderSearch";
import { Icon } from "@/components/NavIcon";
import { SideNav } from "@/components/SideNav";
import { buildNav, NAV_TEXT } from "@/lib/nav";
import { LangLink } from "@/components/LangLink";
import { searchPath, SEARCH_TEXT } from "@/lib/search";
import { remember } from "@/lib/remember";
import { getArticles } from "@/lib/articles";
import { ThemeToggle } from "@/components/ThemeToggle";
import { homeScript, PREFETCH_RULES } from "@/lib/static-pages";
import { SPOILER_SCRIPT } from "@/lib/spoiler";
import { THEME_KEY } from "@/lib/theme";
import "../globals.css";

const font = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "600", "700"], variable: "--font-be-vietnam" });

// Phông tiêu đề và con số: Space Grotesk ở cả hai chế độ. Tệp phông do trang tự phục vụ.
// Barlow SemiBold: phông của tên thương hiệu theo bộ nhận diện Arena. Chỉ dùng cho dòng chữ dưới logo.
const barlow = Barlow({ subsets: ["latin"], weight: ["600"], variable: "--font-barlow" });
const grotesk = Space_Grotesk({ subsets: ["vietnamese", "latin"], weight: ["600"], variable: "--font-space-grotesk" });
// Chạy trước khi vẽ trang để không nháy sai chế độ. Chỉ đọc lựa chọn đã lưu; chưa chọn thì trang tối.
const HEAD_SCRIPT = `${homeScript(SITE_URL)}try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="dark"||t==="light")document.documentElement.dataset.theme=t;${SPOILER_SCRIPT}}catch(e){}`;

/** Mã công khai của Cloudflare Web Analytics (nằm trong HTML của mọi trang, không phải bí mật). Chỉ nhận đúng dạng 32 ký tự hex. */
const BEACON = MEASURING ? process.env.NEXT_PUBLIC_CF_BEACON_TOKEN : null;

export const revalidate = 300;

/** Màu thanh địa chỉ trên điện thoại: trùng thanh trên của trang, vốn tối ở cả hai chế độ. */
export const viewport: Viewport = { themeColor: "#0b1119" };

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
  const [sports, allCategories, posts, facts, articles] = await Promise.all([getSportLeagues(), vi ? getCategories() : [], vi ? getPosts() : [], getNavFacts(), vi ? [] : getArticles("en", 1)]);
  return { sports, allCategories, posts, facts, articles };
});

export default async function RootLayout({ children, params }: Props) {
  const locale = await resolveLocale(params);
  const text = t(locale);
  // Bài viết và chuyên mục hiện chỉ có tiếng Việt.
  const { sports, allCategories, posts, facts, articles } = await frameData(locale);
  const hasKnowledge = (await getKnowledge(locale)).length > 0; // Nhớ một phút; trang còn trống thì chưa dẫn tới.
  // Chuyên mục chưa có bài thì chưa hiện trên menu: bấm vào chỉ thấy trang trống.
  const categories = allCategories.filter((c) => posts.some((p) => p.category.slug === c.slug));
  // Mục Tin tức luôn hiện ở bản tiếng Việt: khung trang được dựng sẵn, chờ có bài mới hiện thì bài đăng xong vài giờ sau mới có lối vào.
  const nav = buildNav(locale, { leagues: facts.leagues, index: facts.index, news: locale === "vi" || articles.length > 0, knowledge: hasKnowledge, sports: sports.length > 0, categories });
  return (
    <html lang={locale} className={`${font.variable} ${grotesk.variable} ${barlow.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
        <script type="speculationrules" dangerouslySetInnerHTML={{ __html: JSON.stringify(PREFETCH_RULES) }} />
      </head>
      <body className="flex min-h-screen flex-col bg-page font-sans text-neutral-900 antialiased">
        <a href="#noi-dung" className="sr-only z-50 rounded-xl bg-accent px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{NAV_TEXT[locale].skip}</a>
        {isSample && (
          <p className="bg-amber-100 px-4 py-2 text-center text-sm">{text.sampleNotice}</p>
        )}
        <header className="on-dark sticky top-0 z-30 border-b border-neutral-200 bg-[#0b1119]">
          <div className="mx-auto flex h-(--bar) max-w-[90rem] items-center gap-3 px-4 xl:px-6">
            {/* Theo bộ nhận diện Arena: dấu hiệu đứng cạnh dòng "Sports Finance". Tên đầy đủ nằm ở nhãn và tiêu đề trang. */}
            <Link href={`/${locale}`} aria-label={SITE_NAME} className="flex min-h-11 shrink-0 items-center gap-3 xl:w-[13.5rem]">
              <Logo size={34} />
              <span aria-hidden="true" className="text-lg leading-none font-semibold whitespace-nowrap [font-family:var(--font-barlow),sans-serif]">{SITE_SHORT}</span>
            </Link>
            <HeaderSearch locale={locale} />
            <nav aria-label={text.language} className="ml-auto flex shrink-0 items-center md:gap-x-1">
              <Link href={searchPath(locale)} aria-label={SEARCH_TEXT[locale].title} className="grid size-11 place-items-center rounded-xl hover:bg-neutral-100 md:hidden"><Icon name="search" /></Link>
              {LOCALES.map((l) => (
                <LangLink key={l} lang={l} current={l === locale}>
                  {l}
                </LangLink>
              ))}
              <ThemeToggle label={text.theme} />
            </nav>
          </div>
        </header>
        <StaleNotice builtAt={process.env.NEXT_PUBLIC_BUILT_AT ?? ""} locale={locale} />
        <div className="frame mx-auto w-full max-w-[90rem] flex-1 md:grid md:grid-cols-[5.25rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]">
        <SideNav nav={nav} locale={locale} />
        <div className="flex min-w-0 flex-col">
        <main id="noi-dung" tabIndex={-1} className="mx-auto w-full max-w-[75rem] flex-1 px-4 py-5 outline-none xl:px-6">{children}</main>
        <footer className="site-footer border-t border-neutral-200 px-4 pb-24 pt-6 text-center text-sm text-neutral-600 md:pb-6">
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
        </div>
        </div>
        <BottomNav nav={nav} locale={locale} />
        {/* Đếm lượt xem bằng Cloudflare Web Analytics: không cookie, không lưu gì trên máy người đọc. Chỉ bật khi đã khai mã (biến CF_BEACON_TOKEN của kho mã); trang quyền riêng tư nói rõ. */}
        {BEACON && <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: BEACON })} />}
      </body>
    </html>
  );
}
