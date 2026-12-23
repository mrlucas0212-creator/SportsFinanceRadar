-- Điều lệ Ligue 1: có nguồn và ngày đọc, đủ ba câu hỏi; ba giải chưa đọc điều lệ vẫn để trống. Không ghi gì.
begin;
do $$
declare
  r record;
begin
  select s.rules, s.rules_source_url, s.rules_verified_at, s.id into r from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'ligue-1';
  assert r.rules -> 'tiebreakers' = '["points", "goal_diff", "head_to_head_points", "head_to_head_goal_diff", "goals_for", "wins"]'::jsonb, 'thứ tự khi bằng điểm theo điều 518 ter';
  assert r.rules #>> '{playoff,relegation_rank}' = '16', 'hạng 16 đá trận tranh suất';
  assert r.rules_source_url is not null and r.rules_verified_at is not null, 'điều lệ phải có nguồn và ngày đọc';
  assert (select count(*) from public.questions where season_id = r.id and kind in ('title', 'top4', 'relegation')) = 3, 'đủ ba câu hỏi';
  assert (select count(*) from public.seasons s join public.competitions c on c.id = s.competition_id
    where c.slug_en in ('la-liga', 'serie-a', 'bundesliga') and s.rules is null) = 3, 'ba giải còn lại chưa có điều lệ';
  assert (select count(*) from public.questions) = 6, 'Ngoại hạng Anh ba câu, Ligue 1 ba câu';
end $$;
rollback;
