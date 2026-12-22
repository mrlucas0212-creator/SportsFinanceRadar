-- Bốn giải mới: đủ giải, mùa, mã nguồn; chưa có điều lệ; đội của giải mới nạp được qua hàm nạp. Đội là giả. Hoàn tác sau khi chạy.
begin;
do $$
declare
  n int; r jsonb;
begin
  select count(*) into n from public.seasons s join public.competitions c on c.id = s.competition_id
    join public.provider_ids i on i.entity_type = 'season' and i.entity_id = s.id and i.provider = 'football-data-org'
    join public.source_priorities p on p.competition_id = c.id and p.source_key = 'football-data-org' and p.priority = 1
    where c.slug_en in ('la-liga', 'serie-a', 'bundesliga', 'ligue-1') and s.label = '2026/27' and s.rules is null and c.is_focus;
  assert n = 4, format('phải có đủ bốn mùa đã nối nguồn và chưa có điều lệ, đang có %s', n);
  assert (select count(*) from public.competitions where slug_en = 'premier-league') = 1, 'Ngoại hạng Anh còn nguyên';
  assert (select count(distinct provider_key) from public.provider_ids where provider = 'football-data-org' and entity_type = 'season') = 5, 'năm mã mùa khác nhau';
  r := public.ingest_squad('football-data-org', '2019:2026', jsonb_build_object('team', jsonb_build_object('key', 'gia-1', 'name', 'Đội Giả', 'short_name', 'Giả', 'slug', 'doi-gia-0015'), 'players', '[]'::jsonb));
  assert (r ->> 'queued')::boolean is false, 'nguồn ưu tiên số một của giải mới được tạo đội';
  assert exists (select 1 from public.teams where slug_en = 'doi-gia-0015'), 'đội đã được tạo';
end $$;
rollback;
