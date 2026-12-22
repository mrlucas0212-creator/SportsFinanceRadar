-- Xác suất tính lại. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; done bigint; open bigint; mv bigint; rows jsonb;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'xs-a', 'xs-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'xs-b', 'xs-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, status, home_score, away_score, slug_vi, slug_en)
    values (season, a, b, now() - interval '2 days', 'finished', 2, 1, 'xs-a-b', 'xs-a-b') returning id into done;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, b, a, now() + interval '2 days', 'xs-b-a', 'xs-b-a') returning id into open;
  insert into public.model_versions (engine, version, status, backtest) values ('match', 'xs-thu', 'primary', '{}') returning id into mv;
  rows := jsonb_build_array(jsonb_build_object('match_id', done, 'p_home', 0.5, 'p_draw', 0.25, 'p_away', 0.25, 'home_rating', 1550.5, 'away_rating', 1480));
  assert public.record_match_expectations(mv, rows) = 1, 'ghi một dòng';
  assert public.record_match_expectations(mv, rows) = 0, 'gọi lại không ghi trùng';
  begin
    perform public.record_match_expectations(mv, jsonb_set(rows, '{0,match_id}', to_jsonb(open)));
    raise exception 'trận chưa đá phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    insert into public.match_expectations (match_id, model_version_id, p_home, p_draw, p_away, home_rating, away_rating) values (open, mv, 0.5, 0.3, 0.3, 1, 1);
    raise exception 'ba xác suất phải cộng lại bằng 1' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    delete from public.match_expectations;
    raise exception 'bảng phải là chỉ-thêm' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role anon;
do $$
begin
  assert (select count(*) from public.match_expectations e join public.matches m on m.id = e.match_id where m.slug_en = 'xs-a-b') = 1, 'người ngoài đọc được';
  begin
    perform public.record_match_expectations(1, '[]');
    raise exception 'anon không được ghi';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
