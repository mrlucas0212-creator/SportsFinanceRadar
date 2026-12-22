export type Category = { slug: string; name: string; description: string };

export type PostSummary = {
  slug: string;
  title: string;
  excerpt: string;
  cover_url: string | null;
  cover_alt: string | null;
  author: string;
  published_at: string;
  updated_at: string;
  category: Category;
};

export type Post = PostSummary & { body: string };
