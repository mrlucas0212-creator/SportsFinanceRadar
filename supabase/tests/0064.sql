-- Điểm theo giải và tuần: cộng lại phải bằng bảng tổng, và tính theo bản chấm mới nhất. Số liệu giả, hoàn tác sau khi thử.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; g record;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-a', 'doi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-b', 'doi-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, '2031-01-08T15:00Z', 'doi-1', 'doi-1') returning id into m;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.6, 0.25, 0.15);
  update public.matches set status = 'finished', home_score = 1, away_score = 0 where id = m;
  perform public.score_predictions();
  update public.matches set home_score = 1, away_score = 1 where id = m;
  perform public.score_predictions();
  select * into g from public.prediction_score_groups where week = '2031-01-06';
  assert g.source = 'mystic' and g.league = 'premier-league' and g.scored = 1 and g.brier_sum = 0.945 and g.hits = 0, 'nhóm sai hoặc đếm cả bản chấm cũ';
  assert (select sum(scored) from public.prediction_score_groups) = (select sum(scored) from public.prediction_score_totals), 'cộng các nhóm không bằng bảng tổng';
  assert not has_table_privilege('anon', 'public.prediction_score_groups', 'INSERT'), 'khách ghi được';
end $$;
rollback;
