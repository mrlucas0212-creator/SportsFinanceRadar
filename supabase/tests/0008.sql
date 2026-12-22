-- Ghi một lần mô phỏng mùa. Đội và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, 'doi-mo-phong', 'doi-mo-phong', 'M', 'M' from public.sports where slug = 'football';
insert into public.model_versions (engine, version, status, backtest) values ('match', 'thu-mua', 'primary', '{}');
set local role service_role;
do $$
declare
  s bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  t bigint := (select id from public.teams where slug_en = 'doi-mo-phong');
  m bigint := (select id from public.model_versions where version = 'thu-mua');
  rows jsonb;
  run bigint;
begin
  assert (select rules -> 'slots' -> 2 ->> 'from_rank' from public.seasons where id = s) = '18' and (select rules_source_url is not null from public.seasons where id = s), 'luật giải có nguồn';
  rows := jsonb_build_array(jsonb_build_object('kind', 'title', 'team_id', t, 'probability', 0.25, 'cause', '{"mean_points": 70.5}'::jsonb),
    jsonb_build_object('kind', 'relegation', 'team_id', t, 'probability', 0.01));
  run := public.record_season_forecast(s, m, 7, 1000, repeat('a', 64), rows);
  perform pg_sleep(0.01);
  perform public.record_season_forecast(s, m, 8, 1000, repeat('b', 64), rows);
  assert (select count(*) from public.question_outcomes where team_id = t) = 2, 'đáp án tạo một lần';
  assert (select count(*) from public.probability_history where simulation_run_id = run) = 2, 'mỗi lần chạy đủ dòng';
  assert (select count(*) from public.simulation_runs where season_id = s) = 2, 'hai lần chạy';
  begin
    perform public.record_season_forecast(s, m, 9, 1000, repeat('c', 64), jsonb_build_array(jsonb_build_object('kind', 'top_scorer', 'team_id', t, 'probability', 0.5)));
    raise exception 'loại câu hỏi chưa khai báo phải bị từ chối' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
  assert (select count(*) from public.simulation_runs where season_id = s) = 2, 'lần bị từ chối không để lại gì';
end $$;
reset role;
set local role anon;
do $$
begin
  assert (select count(*) from public.probability_history) = 4 and (select count(*) from public.questions where kind in ('title', 'top4', 'relegation')) >= 3, 'người đọc xem được';
  begin
    perform public.record_season_forecast(1, 1, 1, 1, repeat('a', 64), '[]');
    raise exception 'anon không được ghi mô phỏng';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
