-- Năm giải trọng tâm có suất cúp châu Âu; Ngoại hạng Anh không khai báo hạng cho Conference League; các suất cả mùa (slots) không đổi. Không ghi gì.
begin;
do $$
declare
  n int;
begin
  select count(*) into n from public.seasons s join public.competitions c on c.id = s.competition_id where c.is_focus and (s.rules #>> '{europe,europa_rank}')::int = 5;
  assert n = 5, 'năm giải đều có hạng dự Europa League';
  select count(*) into n from public.seasons s where (s.rules #>> '{europe,conference_rank}')::int = 6;
  assert n = 4, 'bốn giải có hạng dự Conference League';
  assert (select s.rules #>> '{europe,conference_via}' from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league') = 'league_cup', 'Anh: theo Cúp Liên đoàn';
  assert (select count(*) from public.seasons where rules ? 'europe' and jsonb_array_length(rules -> 'slots') <> 3) = 0, 'slots giữ nguyên ba nhóm';
  assert (select count(*) from public.seasons s join public.competitions c on c.id = s.competition_id where not c.is_focus and s.rules ? 'europe') = 0, 'giải chỉ gom dữ liệu không có suất cúp châu Âu';
end $$;
rollback;
