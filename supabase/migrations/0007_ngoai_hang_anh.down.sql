-- Hoàn tác 0007: bỏ bảng đội hình và hàm nạp, tắt hiển thị nguồn. Trận, đội, cầu thủ đã nạp được giữ lại;
-- khai báo giải và mùa chỉ xoá khi chưa có trận nào.
begin;
drop function public.ingest_matches(text, jsonb), public.ingest_squad(text, text, jsonb);
drop table public.season_squads;
delete from public.provider_ids where provider = 'football-data-org' and entity_type = 'season' and provider_key = '2021:2026'
  and not exists (select 1 from public.matches m where m.season_id = entity_id);
delete from public.seasons s using public.competitions c where c.id = s.competition_id and c.slug_en = 'premier-league' and s.label = '2026/27'
  and not exists (select 1 from public.matches m where m.season_id = s.id);
delete from public.source_priorities p using public.competitions c where c.id = p.competition_id and c.slug_en = 'premier-league'
  and not exists (select 1 from public.seasons s where s.competition_id = c.id);
delete from public.competitions c where c.slug_en = 'premier-league' and not exists (select 1 from public.seasons s where s.competition_id = c.id);
update public.data_sources set may_display = false, terms_checked_at = null, attribution = null, terms_url = 'https://www.football-data.org/terms'
  where key = 'football-data-org';
commit;
