import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  redirects: async () => [
    { source: "/", destination: "/vi", permanent: true },
    // Chỉ số đổi tên thành Radar Index (24/12/2026): đường dẫn cũ chuyển sang đường dẫn mới để liên kết đã chia sẻ không gãy.
    { source: "/:locale(vi|en)/lucas-index", destination: "/:locale/radar-index", permanent: true },
    { source: "/vi/thuat-ngu/lucas-index", destination: "/vi/thuat-ngu/radar-index", permanent: true },
    { source: "/en/glossary/lucas-index", destination: "/en/glossary/radar-index", permanent: true },
  ],
  images: {
    // Ảnh bìa để trong Supabase Storage (bucket công khai).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
};

export default config;
