import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  redirects: async () => [{ source: "/", destination: "/vi", permanent: false }],
  images: {
    // Ảnh bìa để trong Supabase Storage (bucket công khai).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
};

export default config;
