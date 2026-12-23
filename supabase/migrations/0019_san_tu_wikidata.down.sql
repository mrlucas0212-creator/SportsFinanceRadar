-- Hoàn tác 0019: gỡ sân lấy từ Wikidata và trả nguồn về trạng thái chưa duyệt hiển thị.
begin;
drop function public.ingest_team_venue(jsonb);
update public.teams set venue_id = null where venue_id in (select entity_id from public.provider_ids where provider = 'wikidata' and entity_type = 'venue');
delete from public.venues where id in (select entity_id from public.provider_ids where provider = 'wikidata' and entity_type = 'venue');
delete from public.provider_ids where provider = 'wikidata' and entity_type in ('venue', 'team');
update public.data_sources set attribution = null, may_display = false, may_redistribute = false, terms_checked_at = null where key = 'wikidata';
commit;
