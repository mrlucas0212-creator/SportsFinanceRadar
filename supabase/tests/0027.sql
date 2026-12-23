-- Chấm theo 90 phút. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; cup bigint; league bigint;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'chin-muoi-a', 'chin-muoi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'chin-muoi-b', 'chin-muoi-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, status, slug_vi, slug_en)
    values (season, a, b, now() + interval '1 day', 'scheduled', 'chin-muoi-cup', 'chin-muoi-cup') returning id into cup;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, status, slug_vi, slug_en)
    values (season, b, a, now() + interval '2 day', 'scheduled', 'chin-muoi-league', 'chin-muoi-league') returning id into league;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (cup, 'mystic', 0.5, 0.3, 0.2), (league, 'mystic', 0.5, 0.3, 0.2);
  -- Trận cúp: 1–1 sau 90 phút, 2–1 sau hiệp phụ. Trận thường: không có score_90 thì dùng tỉ số cuối.
  update public.matches set status = 'finished', home_score = 2, away_score = 1, extra = extra || '{"score_90":{"home":1,"away":1}}' where id = cup;
  update public.matches set status = 'finished', home_score = 0, away_score = 3 where id = league;
  assert public.score_predictions() = 2, 'chấm cả hai trận';
  assert (select outcome = 'draw' and home_score = 1 and away_score = 1 and not hit and brier = 0.78 from public.prediction_scores s join public.predictions p on p.id = s.prediction_id where p.match_id = cup),
    'trận có hiệp phụ được chấm là hoà theo 90 phút';
  assert (select outcome = 'away' and home_score = 0 and away_score = 3 from public.prediction_scores s join public.predictions p on p.id = s.prediction_id where p.match_id = league),
    'không có score_90 thì theo tỉ số cuối';
end $$;
rollback;
