-- Điều lệ La Liga và Serie A: có nguồn và ngày đọc, đủ câu hỏi; Bundesliga vẫn để trống. Không ghi gì.
begin;
do $$
declare
  r record;
begin
  for r in select c.slug_en, c.name_vi, s.id, s.rules, s.rules_source_url, s.rules_verified_at from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en in ('la-liga', 'serie-a') loop
    assert r.rules -> 'tiebreakers' = '["points", "head_to_head_points", "head_to_head_goal_diff", "goal_diff", "goals_for"]'::jsonb, r.slug_en || ': thứ tự khi bằng điểm';
    assert r.rules #> '{slots,2}' = '{"label_key": "relegation", "from_rank": 18, "to_rank": 20}'::jsonb, r.slug_en || ': ba đội cuối xuống hạng';
    assert r.rules_source_url is not null and r.rules_verified_at is not null, r.slug_en || ': phải có nguồn và ngày đọc';
    assert (select count(*) from public.questions where season_id = r.id and kind in ('title', 'top4', 'relegation')) = 3, r.slug_en || ': đủ ba câu hỏi';
    assert (select title_vi from public.questions where season_id = r.id and kind = 'title') = 'Đội nào vô địch ' || r.name_vi || ' 2026/27?', r.slug_en || ': tên giải trong câu hỏi';
  end loop;
  assert (select (rules #>> '{playoff,tie_decider}')::boolean from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'serie-a'), 'Serie A có trận quyết định khi bằng điểm';
  assert (select rules -> 'playoff' is null from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'la-liga'), 'La Liga không có';
  assert (select s.rules is null from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'bundesliga'), 'Bundesliga chưa có điều lệ';
  assert (select count(*) from public.questions) = 12, 'bốn giải, mỗi giải ba câu';
end $$;
rollback;
