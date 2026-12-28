-- Đa môn: quyền đọc, dự đoán chỉ khoá trước giờ và không sửa được. Dữ liệu là giả.
begin;
do $$
declare l bigint; a bigint; b bigint; g bigint; old bigint;
begin
  assert (select count(*) from public.sport_leagues) >= 80, 'đủ giải';
  assert (select count(distinct sport) from public.sport_leagues) = 9, 'chín môn';
  select id into l from public.sport_leagues where slug = 'nba';
  insert into public.sport_teams (sport, api, provider_key, name) values ('basketball', 'thu', '1', 'Đội A') returning id into a;
  insert into public.sport_teams (sport, api, provider_key, name) values ('basketball', 'thu', '2', 'Đội B') returning id into b;
  insert into public.sport_games (league_id, season, provider_key, home_team_id, away_team_id, starts_at, status) values (l, 2027, 't1', a, b, now() + interval '1 day', 'scheduled') returning id into g;
  insert into public.sport_games (league_id, season, provider_key, home_team_id, away_team_id, starts_at, status, home_score, away_score) values (l, 2027, 't2', a, b, now() - interval '1 day', 'finished', 100, 90) returning id into old;
  insert into public.sport_predictions (game_id, version, home, draw, away, margin, locked_at) values (g, 1, 0.6, 0, 0.4, 3, now() - interval '9 days');
  assert (select locked_at = now() from public.sport_predictions where game_id = g), 'giờ khoá do máy chủ ghi';
  begin insert into public.sport_predictions (game_id, version, home, draw, away, margin) values (old, 1, 0.6, 0, 0.4, 3); assert false, 'trận đã đá thì không khoá được'; exception when check_violation then null; end;
  begin update public.sport_predictions set home = 0.9 where game_id = g; assert false, 'không sửa được'; exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$
begin
  perform id, slug, standings, radar from public.sport_leagues limit 1;
  perform id, name from public.sport_teams limit 1;
  begin perform api_query from public.sport_leagues limit 1; assert false, 'mã của nguồn phải kín'; exception when insufficient_privilege then null; end;
  begin perform provider_key from public.sport_games limit 1; assert false, 'mã trận của nguồn phải kín'; exception when insufficient_privilege then null; end;
  begin insert into public.sport_teams (sport, api, provider_key, name) values ('x', 'x', 'x', 'x'); assert false, 'khách không ghi được'; exception when insufficient_privilege then null; end;
end $$;
rollback;
