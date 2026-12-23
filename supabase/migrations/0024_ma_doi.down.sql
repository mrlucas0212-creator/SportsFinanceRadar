-- Hoàn tác 0024: bỏ mã ba chữ của đội.
begin;
drop function public.ingest_team_code(text, text, text);
alter table public.teams drop column code;
commit;
