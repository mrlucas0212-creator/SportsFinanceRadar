-- Hoàn tác 0023: bỏ số liệu ghi bàn của cầu thủ.
begin;
drop function public.ingest_scorers(text, text, jsonb);
drop view public.current_player_season_stats;
drop table public.player_season_stats;
commit;
