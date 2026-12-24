-- Hoàn tác 0034: bỏ huy hiệu đội.
begin;
drop function public.ingest_team_crest(text, text, text);
alter table public.teams drop column crest_url;
commit;
