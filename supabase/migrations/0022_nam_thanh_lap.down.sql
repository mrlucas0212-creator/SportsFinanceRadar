-- Hoàn tác 0022: bỏ hàm ghi và các năm thành lập đã lấy từ Wikidata.
begin;
drop function public.ingest_team_founded(jsonb);
update public.teams set founded_on = null, founded_on_precision = 'unknown', founded_on_source = null where founded_on_source = 'wikidata';
commit;
