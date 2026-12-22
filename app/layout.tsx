import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { getCategories, isSample } from "@/lib/posts";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const font = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "600", "700"], variable: "--font-be-vietnam" });

export const revalidate = 300;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} – Tin tức thể thao`, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  openGraph: { siteName: SITE_NAME, locale: "vi_VN", type: "website" },
  alternates: { types: { "application/rss+xml": "/rss.xml" } },
  ...(isSample && { robots: { index: false, follow: false } }),
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const categories = await getCategories();
  return (
    <html lang="vi" className={font.variable}>
      <body className="flex min-h-screen flex-col bg-white font-sans text-neutral-900 antialiased">
        {isSample && (
          <p className="bg-amber-100 px-4 py-2 text-center text-sm">Đang hiện bài mẫu: chưa nối Supabase.</p>
        )}
        <header className="border-b border-neutral-200">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-4">
            <Link href="/" className="text-2xl font-bold">
              {SITE_NAME}
            </Link>
            <nav aria-label="Chuyên mục" className="flex flex-wrap gap-x-5">
              {categories.map((c) => (
                <Link key={c.slug} href={`/chuyen-muc/${c.slug}`} className="py-1 font-semibold hover:text-red-700">
                  {c.name}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-neutral-200 px-4 py-6 text-center text-sm text-neutral-600">
          {SITE_NAME} ·{" "}
          <a href="/rss.xml" className="hover:underline">
            RSS
          </a>
        </footer>
      </body>
    </html>
  );
}
