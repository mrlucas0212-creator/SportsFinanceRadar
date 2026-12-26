-- Champions League có hai suất của vòng phân hạng và hai câu hỏi tương ứng; điều lệ còn lại giữ nguyên. Không ghi gì.
begin;
do $$
declare
  r record;
begin
  select s.id, s.rules into r from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'champions-league';
  assert r.rules -> 'slots' = '[{"label_key": "top8", "from_rank": 1, "to_rank": 8}, {"label_key": "top24", "from_rank": 1, "to_rank": 24}]'::jsonb, 'hai suất khớp điều lệ vòng phân hạng';
  assert (r.rules #>> '{slots,0,to_rank}')::int = (r.rules #>> '{league_phase,direct_to_rank}')::int and (r.rules #>> '{slots,1,to_rank}')::int = (r.rules #>> '{league_phase,playoff_to_rank}')::int, 'suất và vùng của bảng cùng một ngưỡng';
  assert jsonb_array_length(r.rules -> 'tiebreakers') = 9, 'tiêu chí xếp hạng giữ nguyên';
  assert (select array_agg(kind order by kind) from public.questions where season_id = r.id and kind like 'top%') = array['top24', 'top8'], 'hai câu hỏi của vòng phân hạng';
  assert (select count(*) from public.questions where season_id <> r.id) = 15, 'năm giải trọng tâm vẫn đủ ba câu mỗi giải';
end $$;
rollback;
