-- Hoàn tác 0036: bỏ CMS trong ứng dụng.
begin;
drop function public.article_transition(bigint, text, text, timestamptz);
drop function public.article_save(bigint, jsonb);
drop function public.author_save(bigint, text, text, text, text, uuid);
drop function public.staff_set(uuid, text, text, boolean);
drop function public.audit(text, text, text, jsonb);
drop function public.require_staff(text[], boolean);
drop table public.audit_log;
drop table public.article_revisions;
drop table public.articles;
drop table public.authors;
drop policy staff_read_self on public.staff;
drop function public.staff_role();
drop table public.staff;
drop function public.has_second_factor();
drop function public.current_user_id();
commit;
