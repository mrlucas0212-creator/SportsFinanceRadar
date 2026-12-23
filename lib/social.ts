import type { Metadata } from "next";
import manifest from "./cards-manifest.json" with { type: "json" };
import { CARD_SIZE, cardImage, type CardManifest } from "./cards";
import { t, type Locale } from "./i18n";
import type { LeagueKey } from "./leagues";
import { SITE_NAME } from "./site";

/**
 * Phần mạng xã hội của một trang: ảnh thẻ, tiêu đề, mô tả. Khai báo `openGraph` ở trang con thay hẳn phần của trang cha,
 * nên tên trang và ngôn ngữ phải ghi lại ở đây.
 */
export function social(locale: Locale, page: { title: string; description: string; path: string }, target: { match?: number; team?: number; league?: LeagueKey; indicator?: string } = {}): Pick<Metadata, "openGraph" | "twitter"> {
  const url = cardImage(manifest as CardManifest, locale, target);
  const images = url ? [{ url, ...CARD_SIZE, alt: page.title }] : undefined;
  return {
    openGraph: { siteName: SITE_NAME, locale: t(locale).ogLocale, type: "website", url: page.path, title: page.title, description: page.description, images },
    twitter: { card: url ? "summary_large_image" : "summary", title: page.title, description: page.description, images: url ? [url] : undefined },
  };
}

/** Trang không có thẻ ảnh riêng: tiêu đề, mô tả, đường dẫn chuẩn và phần mạng xã hội đi cùng nhau, để thẻ chia sẻ không trỏ nhầm về trang chủ. */
export function pageMeta(locale: Locale, title: string, description: string, alternates: { canonical: string; languages?: Record<string, string> }): Metadata {
  return { title, description, alternates, ...social(locale, { title, description, path: alternates.canonical }) };
}
