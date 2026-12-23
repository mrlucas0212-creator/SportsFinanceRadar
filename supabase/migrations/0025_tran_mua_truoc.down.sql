-- Hoàn tác 0025: bỏ kết quả các mùa trước.
begin;
drop function public.ingest_past_results(text, text, jsonb);
drop table public.past_results;
commit;
