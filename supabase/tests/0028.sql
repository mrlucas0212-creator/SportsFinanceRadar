-- Khai báo Champions League. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
begin
  assert (select format = 'cup' and not is_focus from public.competitions where slug_en = 'champions-league'), 'giải là cúp, không phải giải trọng tâm';
  assert (select count(*) = 1 from public.provider_ids p join public.seasons s on s.id = p.entity_id and p.entity_type = 'season'
    join public.competitions c on c.id = s.competition_id where c.slug_en = 'champions-league' and p.provider = 'football-data-org' and p.provider_key = '2001:2026'), 'mã mùa của nguồn';
  -- 0031 thêm điều lệ vòng phân hạng nhưng để `slots` rỗng: vẫn không có gì để mô phỏng.
  assert (select coalesce(jsonb_array_length(rules -> 'slots'), 0) = 0 from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'champions-league'), 'không có suất cả mùa thì không mô phỏng';
  assert (select count(*) = 1 from public.source_priorities sp join public.competitions c on c.id = sp.competition_id where c.slug_en = 'champions-league'), 'nguồn ưu tiên';
end $$;
rollback;
