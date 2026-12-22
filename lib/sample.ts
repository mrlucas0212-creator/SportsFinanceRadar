import type { Category, Post } from "./types";

// Bài mẫu để xem giao diện khi chưa nối Supabase. Không phải tin thật.
export const SAMPLE_CATEGORIES: Category[] = [
  { slug: "bong-da", name: "Bóng đá", description: "Tin tức và phân tích bóng đá." },
  { slug: "bong-ro", name: "Bóng rổ", description: "Tin tức và phân tích bóng rổ." },
  { slug: "quan-vot", name: "Quần vợt", description: "Tin tức và phân tích quần vợt." },
  { slug: "chay-bo", name: "Chạy bộ", description: "Kinh nghiệm tập luyện và giải chạy." },
];

export const SAMPLE_POSTS: Post[] = SAMPLE_CATEGORIES.map((category, i) => {
  const date = new Date(Date.UTC(2026, 0, 20 - i, 2)).toISOString();
  return {
    slug: `bai-mau-${category.slug}`,
    title: `[Bài mẫu] Bài viết chuyên mục ${category.name}`,
    excerpt: "Đây là bài mẫu để xem giao diện, không phải tin thật.",
    body: "Nội dung mẫu. Nối Supabase để hiện bài thật.\n\n## Tiêu đề mục\n\nĐoạn văn mẫu.",
    cover_url: null,
    cover_alt: null,
    author: "Ban biên tập",
    published_at: date,
    updated_at: date,
    category,
  };
});
