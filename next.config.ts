import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Lúc dựng bản này: dải báo "số liệu đang chậm cập nhật" so mốc này với giờ trên máy người đọc.
  env: { NEXT_PUBLIC_BUILT_AT: new Date().toISOString() },
  redirects: async () => [
    { source: "/", destination: "/vi", permanent: true },
    // Chỉ số đổi tên thành Radar Index (24/12/2026): đường dẫn cũ chuyển sang đường dẫn mới để liên kết đã chia sẻ không gãy.
    { source: "/:locale(vi|en)/lucas-index", destination: "/:locale/radar-index", permanent: true },
    // Mục "Bài viết" đổi thành "Tin tức" (24/12/2026).
    { source: "/vi/bai-viet/:path*", destination: "/vi/tin-tuc/:path*", permanent: true },
    { source: "/en/articles/:path*", destination: "/en/news/:path*", permanent: true },
    { source: "/vi/thuat-ngu/lucas-index", destination: "/vi/thuat-ngu/radar-index", permanent: true },
    { source: "/en/glossary/lucas-index", destination: "/en/glossary/radar-index", permanent: true },
  ],
  images: {
    // Ảnh bìa để trong Supabase Storage (bucket công khai).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
};

export default config;
