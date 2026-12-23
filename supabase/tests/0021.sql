-- Điều lệ Bundesliga: có nguồn, ngày đọc, trận tranh suất ở hạng 16, đủ ba câu hỏi; cả năm giải đều có điều lệ. Không ghi gì.
begin;
do $$
declare
  r record;
begin
  select s.id, s.rules, s.rules_source_url, s.rules_verified_at into r from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'bundesliga';
  -- 0029 nối thêm bàn sân khách vào sau; bốn tiêu chí đầu vẫn phải đúng thứ tự này.
  assert (select jsonb_agg(v order by n) from jsonb_array_elements(r.rules -> 'tiebreakers') with ordinality t (v, n) where n <= 4)
    = '["points", "goal_diff", "goals_for", "head_to_head_goal_diff"]'::jsonb, 'thứ tự khi bằng điểm';
  assert r.rules #> '{slots,2}' = '{"label_key": "relegation", "from_rank": 17, "to_rank": 18}'::jsonb, 'hai đội cuối xuống hạng';
  assert (r.rules #>> '{playoff,relegation_rank}')::int = 16, 'hạng 16 đá tranh suất';
  assert r.rules_source_url is not null and r.rules_verified_at is not null, 'phải có nguồn và ngày đọc';
  assert (select count(*) from public.questions where season_id = r.id) = 3, 'đủ ba câu hỏi';
  -- Chỉ xét giải trọng tâm: giải đang gom dữ liệu (0028) chưa có điều lệ là đúng.
  assert (select count(*) from public.seasons s join public.competitions c on c.id = s.competition_id where c.is_focus and s.rules is null) = 0, 'cả năm giải đã có điều lệ';
  assert (select count(*) from public.questions q join public.seasons s on s.id = q.season_id join public.competitions c on c.id = s.competition_id where c.is_focus) = 15, 'năm giải, mỗi giải ba câu';
end $$;
rollback;
