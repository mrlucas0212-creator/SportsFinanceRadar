-- Champions League có điều lệ vòng phân hạng, có nguồn và ngày đọc. Suất và câu hỏi của vòng phân hạng do 0033 thêm. Không ghi gì.
begin;
do $$
declare
  r record;
begin
  select s.id, s.rules, s.rules_source_url, s.rules_verified_at into r from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'champions-league';
  assert r.rules -> 'tiebreakers' = '["points", "goal_diff", "goals_for", "away_goals", "wins", "away_wins", "opponent_points", "opponent_goal_diff", "opponent_goals_for"]'::jsonb, 'thứ tự theo điều 18.01';
  assert (r.rules #>> '{league_phase,direct_to_rank}')::int = 8 and (r.rules #>> '{league_phase,playoff_to_rank}')::int = 24 and (r.rules #>> '{league_phase,teams}')::int = 36, 'ba vùng của bảng';
  assert r.rules_source_url is not null and r.rules_verified_at is not null, 'phải có nguồn và ngày đọc';
  assert (select count(*) from public.questions where season_id <> r.id) = 15, 'năm giải trọng tâm vẫn đủ ba câu mỗi giải';
end $$;
rollback;
