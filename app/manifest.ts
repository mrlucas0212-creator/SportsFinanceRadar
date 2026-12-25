import type { MetadataRoute } from "next";
import { DEFAULT_LOCALE, t } from "@/lib/i18n";
import { SITE_NAME, SITE_SHORT } from "@/lib/site";

/**
 * Khai báo để trình duyệt cho "Thêm vào màn hình chính". Không có service worker: trang vẫn cần mạng, không lưu ngoại tuyến,
 * không gửi thông báo. Mở từ biểu tượng thì vào trang chủ của ngôn ngữ mặc định.
 */
export default function manifest(): MetadataRoute.Manifest {
  const text = t(DEFAULT_LOCALE);
  return {
    name: `${SITE_NAME} – ${text.tagline}`,
    short_name: SITE_SHORT,
    description: text.description,
    lang: DEFAULT_LOCALE,
    start_url: `/${DEFAULT_LOCALE}?nguon=man-hinh-chinh`,
    scope: "/",
    display: "standalone",
    background_color: "#0b1119",
    theme_color: "#0b1119",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
