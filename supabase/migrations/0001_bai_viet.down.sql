-- Hoàn tác 0001. XOÁ toàn bộ bài viết và chuyên mục.
begin;
drop table if exists public.posts;
drop table if exists public.categories;
drop function if exists public.set_updated_at();
commit;
