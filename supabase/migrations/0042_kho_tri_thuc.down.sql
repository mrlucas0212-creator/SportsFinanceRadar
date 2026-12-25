begin;
drop function public.search_kb(text, text, int);
drop policy kb_sources_read_public on public.kb_sources;
drop table public.kb_entries;
drop table public.kb_sources;
drop function public.kb_tsv(text, text[], text);
drop function public.kb_fold(text);
commit;
