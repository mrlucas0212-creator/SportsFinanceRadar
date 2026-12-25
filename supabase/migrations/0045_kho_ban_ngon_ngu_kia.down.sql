begin;

alter table public.kb_entries drop column if exists twin_slug;

commit;
