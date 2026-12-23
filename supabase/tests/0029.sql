-- Bàn sân khách đã nằm trong thứ tự xếp hạng của Ngoại hạng Anh và Bundesliga; phần còn lại của điều lệ và ba giải kia không đổi. Không ghi gì.
begin;
do $$
declare
  pl jsonb; bl jsonb;
begin
  select s.rules into pl from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league';
  select s.rules into bl from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'bundesliga';
  assert pl -> 'tiebreakers' = '["points", "goal_diff", "goals_for", "head_to_head_points", "head_to_head_away_goals"]'::jsonb, 'Ngoại hạng Anh';
  assert bl -> 'tiebreakers' = '["points", "goal_diff", "goals_for", "head_to_head_goal_diff", "head_to_head_away_goals", "away_goals"]'::jsonb, 'Bundesliga';
  assert (bl #>> '{playoff,relegation_rank}')::int = 16 and jsonb_array_length(pl -> 'slots') = 3, 'phần còn lại của điều lệ giữ nguyên';
  assert (select count(*) from public.seasons s join public.competitions c on c.id = s.competition_id where c.is_focus and s.rules::text like '%away_goals%') = 2, 'trong năm giải trọng tâm chỉ hai giải có bàn sân khách';
end $$;
rollback;
