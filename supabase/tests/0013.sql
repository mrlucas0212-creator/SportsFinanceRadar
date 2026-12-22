-- Tóm tắt mô phỏng. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; c bigint; mv bigint; h text := repeat('b', 64);
  ranks jsonb; points jsonb := '[{"rank":1,"mean":80.5,"p10":76,"p50":80,"p90":85}]';
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'tt-a', 'tt-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'tt-b', 'tt-b', 'B', 'B') returning id into b;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'tt-c', 'tt-c', 'C', 'C') returning id into c;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, now() + interval '1 day', 'tt-a-b', 'tt-a-b');
  insert into public.model_versions (engine, version, status, backtest) values ('match', 'tt-thu', 'primary', '{}') returning id into mv;
  ranks := jsonb_build_array(jsonb_build_object('team_id', a, 'ranks', '[0.6,0.4]'::jsonb), jsonb_build_object('team_id', b, 'ranks', '[0.4,0.6]'::jsonb));
  begin
    perform public.record_simulation_summary(season, mv, h, ranks, points);
    raise exception 'phải có lần mô phỏng trước' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
  perform public.record_season_forecast(season, mv, 1, 800, h, jsonb_build_array(jsonb_build_object('kind', 'title', 'team_id', a, 'probability', 0.6, 'cause', null)));
  begin
    perform public.record_simulation_summary(season, mv, h, jsonb_build_array(jsonb_build_object('team_id', c, 'ranks', '[1]'::jsonb)), points);
    raise exception 'đội ngoài mùa phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  assert public.record_simulation_summary(season, mv, h, ranks, points), 'ghi lần đầu';
  assert not public.record_simulation_summary(season, mv, h, ranks, points), 'gọi lại không ghi trùng';
  begin
    delete from public.simulation_summaries;
    raise exception 'bảng phải là chỉ-thêm' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role anon;
do $$
begin
  assert (select count(*) from public.simulation_summaries s join public.model_versions m on m.id = s.model_version_id where m.version = 'tt-thu') = 1, 'người ngoài đọc được';
  begin
    perform public.record_simulation_summary(1, 1, 'x', '[]', '[]');
    raise exception 'anon không được ghi';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
