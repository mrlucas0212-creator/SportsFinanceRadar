-- Khai báo bốn giải chỉ số liệu. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
begin
  assert (select count(*) = 4 and bool_and(format = 'league' and not is_focus) from public.competitions where slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao')), 'bốn giải, không phải giải trọng tâm';
  assert (select count(*) = 4 from public.provider_ids p join public.seasons s on s.id = p.entity_id and p.entity_type = 'season'
    join public.competitions c on c.id = s.competition_id
    where p.provider = 'football-data-org' and (c.slug_en, p.provider_key) in (('championship', '2016:2026'), ('eredivisie', '2003:2026'), ('primeira-liga', '2017:2026'), ('brasileirao', '2013:2026'))), 'mã mùa của nguồn';
  assert (select count(*) = 4 from public.seasons s join public.competitions c on c.id = s.competition_id
    where c.slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao') and s.rules is null), 'chưa có điều lệ thì để trống';
  assert (select count(*) = 4 from public.source_priorities sp join public.competitions c on c.id = sp.competition_id where c.slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao')), 'nguồn ưu tiên';
end $$;
rollback;
