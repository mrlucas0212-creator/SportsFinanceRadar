-- Ghi lần mô phỏng tính lại sau. Đội và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, 'doi-tinh-lai', 'doi-tinh-lai', 'M', 'M' from public.sports where slug = 'football';
insert into public.model_versions (engine, version, status, backtest) values ('match', 'thu-tinh-lai', 'primary', '{}');
set local role service_role;
do $$
declare
  s bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  t bigint := (select id from public.teams where slug_en = 'doi-tinh-lai');
  m bigint := (select id from public.model_versions where version = 'thu-tinh-lai');
  rows jsonb := jsonb_build_array(jsonb_build_object('kind', 'title', 'team_id', t, 'probability', 0.25));
  run bigint;
begin
  run := public.record_season_forecast(s, m, 7, 1000, repeat('a', 64), rows, '2026-09-01T00:00:00Z');
  assert (select as_of = '2026-09-01T00:00:00Z' and created_at > as_of from public.simulation_runs where id = run), 'mốc quá khứ được giữ';
  assert (select as_of = '2026-09-01T00:00:00Z' from public.probability_history where simulation_run_id = run), 'dòng xác suất cùng mốc';
  perform public.record_season_forecast(s, m, 8, 1000, repeat('b', 64), rows);
  assert (select count(*) from public.simulation_runs where model_version_id = m and as_of > now() - interval '1 minute') = 1, 'không truyền mốc thì lấy giờ hiện tại';
  begin
    perform public.record_season_forecast(s, m, 9, 1000, repeat('c', 64), rows, now() + interval '1 day');
    raise exception 'mốc tương lai phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
end $$;
reset role;
rollback;
