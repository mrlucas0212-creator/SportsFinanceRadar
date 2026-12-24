-- Hoàn tác 0035: bỏ khai báo bốn giải chỉ số liệu. Giải nào đã có trận thì giữ nguyên, vì trận, đội và cầu thủ đã nạp không tự xoá.
begin;
delete from public.provider_ids i using public.seasons s, public.competitions c
  where i.provider = 'football-data-org' and i.entity_type = 'season' and i.entity_id = s.id and c.id = s.competition_id
    and c.slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao') and not exists (select 1 from public.matches m where m.season_id = s.id);
delete from public.seasons s using public.competitions c where c.id = s.competition_id and c.slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao')
  and not exists (select 1 from public.matches m where m.season_id = s.id);
delete from public.source_priorities p using public.competitions c where c.id = p.competition_id and c.slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao')
  and not exists (select 1 from public.seasons s where s.competition_id = c.id);
delete from public.competitions c where c.slug_en in ('championship', 'eredivisie', 'primeira-liga', 'brasileirao') and not exists (select 1 from public.seasons s where s.competition_id = c.id);
commit;
