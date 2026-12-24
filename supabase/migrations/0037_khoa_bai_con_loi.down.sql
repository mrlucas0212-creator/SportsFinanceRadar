begin;
drop trigger if exists article_gate on public.articles;
drop function if exists public.article_gate();
drop function if exists public.article_ready(jsonb);
commit;
