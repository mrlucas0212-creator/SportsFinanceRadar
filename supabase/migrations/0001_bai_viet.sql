-- Chuyên mục và bài viết. Người đọc chỉ thấy bài đã xuất bản và đã tới giờ đăng.
begin;

create table public.categories (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text not null default '',
  position int not null default 0
);

create table public.posts (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.categories (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  excerpt text not null,
  body text not null default '',
  cover_url text,
  cover_alt text,
  author text not null default 'Ban biên tập',
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);

create index posts_published_idx on public.posts (published_at desc) where status = 'published';
create index posts_category_idx on public.posts (category_id, published_at desc);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();

alter table public.categories enable row level security;
alter table public.posts enable row level security;

-- Chỉ đọc. Viết bài qua Supabase Dashboard cho tới khi có trang quản trị.
revoke all on public.categories, public.posts from anon, authenticated;
grant select on public.categories, public.posts to anon, authenticated;

create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy posts_read_published on public.posts for select to anon, authenticated
  using (status = 'published' and published_at <= now());

insert into public.categories (slug, name, description, position) values
  ('bong-da', 'Bóng đá', 'Tin tức và phân tích bóng đá.', 1),
  ('bong-ro', 'Bóng rổ', 'Tin tức và phân tích bóng rổ.', 2),
  ('quan-vot', 'Quần vợt', 'Tin tức và phân tích quần vợt.', 3),
  ('chay-bo', 'Chạy bộ', 'Kinh nghiệm tập luyện và giải chạy.', 4);

commit;
