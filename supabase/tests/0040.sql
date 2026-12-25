-- So bản bóng với bản chính trên cùng trận. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m1 bigint; m2 bigint; main bigint; shadow bigint;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'bong-a', 'bong-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'bong-b', 'bong-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, now() + interval '1 day', 'bong-1', 'bong-1') returning id into m1;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, b, a, now() + interval '2 days', 'bong-2', 'bong-2') returning id into m2;
  insert into public.model_versions (engine, version, status, backtest) values ('match', 'bong-chinh', 'primary', '{}') returning id into main;
  insert into public.model_versions (engine, version, status) values ('match', 'bong-thu', 'shadow') returning id into shadow;
  insert into public.predictions (match_id, source, model_version_id, p_home, p_draw, p_away) values
    (m1, 'model', main, 0.5, 0.3, 0.2), (m1, 'model', shadow, 0.6, 0.2, 0.2),
    (m2, 'model', main, 0.5, 0.3, 0.2), (m2, 'model', shadow, 0.4, 0.3, 0.3);
  update public.matches set status = 'finished', home_score = 1, away_score = 0 where id in (m1, m2);
  perform public.score_predictions();
  -- Trận 1 và 2 đều là đội nhà thắng. Bản chính: 0,38 mỗi trận. Bản bóng: 0,24 và 0,54.
  assert (select matches = 2 and brier_primary = 0.38 and brier_shadow = 0.39 and shadow_better_by = -0.01 and standard_error = 0.15
    from public.shadow_comparison where shadow_version = 'bong-thu'), 'so ghép cặp trên cùng trận';
end $$;
set local role anon;
do $$ begin
  perform 1 from public.shadow_comparison;
  raise exception 'người đọc không được xem bảng so bản bóng' using errcode = 'P0001';
exception when insufficient_privilege then null;
end $$;
reset role;
set local role service_role;
do $$ begin assert (select count(*) from public.shadow_comparison where shadow_version = 'bong-thu') = 1, 'worker đọc được'; end $$;
reset role;
rollback;
