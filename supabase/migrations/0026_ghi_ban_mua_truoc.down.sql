-- Hoàn tác 0026: bỏ tổng số bàn các mùa trước.
begin;
drop function public.ingest_past_scorers(text, text, int, jsonb);
drop table public.player_past_seasons;
commit;
