-- Nạp đội hình và trận theo lô. Tên và ngày sinh là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  r jsonb; t bigint; p1 bigint;
  players jsonb := (select jsonb_agg(jsonb_build_object('key', 'p' || i, 'name', 'Người ' || i, 'slug', 'nguoi-' || i, 'position', 'forward', 'born', '1999-01-02')) from generate_series(1, 12) i);
  squad jsonb := jsonb_build_object('team', '{"key":"t1","name":"Đội Một","short_name":"Một","slug":"doi-mot"}'::jsonb, 'players', players);
  two jsonb := jsonb_build_object('team', '{"key":"t2","name":"Đội Hai","short_name":"Hai","slug":"doi-hai"}'::jsonb,
    'players', '[{"key":"q1","name":"Người 1","slug":"nguoi-1","position":null,"born":null}]'::jsonb);
  game jsonb := '{"provider_key":"g1","competition":{"key":"2021","name":"-"},"season_key":"2026","round":"1","home":{"key":"t1","name":"-"},
    "away":{"key":"t2","name":"-"},"kickoff_at":"2026-08-21T19:00:00Z","status":"scheduled","minute":null,"score":null,"score_90":null}';
begin
  r := public.ingest_squad('football-data-org', '2021:2026', squad);
  assert (r ->> 'added')::int = 12, 'tạo 12 cầu thủ';
  r := public.ingest_squad('football-data-org', '2021:2026', squad);
  assert r = '{"queued":false,"added":0,"changed":0,"left":0,"skipped":0}', 'chạy lại không đổi gì: ' || r;
  select id into t from public.teams where slug_en = 'doi-mot';
  select id into p1 from public.players where slug = 'nguoi-1';

  perform public.ingest_squad('football-data-org', '2021:2026', two);
  assert exists (select 1 from public.players where slug = 'nguoi-1-q1' and birth_date is null), 'trùng tên là hai người, đường dẫn khác nhau';

  -- Một người rời đội, một người sửa ngày sinh.
  r := public.ingest_squad('football-data-org', '2021:2026', jsonb_set(squad, '{players}', jsonb_set(players - 11, '{0,born}', '"1999-01-03"')));
  assert (r ->> 'left')::int = 1 and (r ->> 'changed')::int = 1, 'một rời đội, một sửa ngày: ' || r;
  assert (select birth_date from public.players where id = p1) = '1999-01-03', 'nguồn sửa ngày thì theo';
  update public.players set birth_date = '1998-05-05', birth_date_source = 'nguoi-duyet' where id = p1;
  perform public.ingest_squad('football-data-org', '2021:2026', squad);
  assert (select birth_date from public.players where id = p1) = '1998-05-05', 'ngày do người duyệt sửa thì giữ';
  r := public.ingest_squad('football-data-org', '2021:2026', jsonb_set(squad, '{players}', '[]'));
  assert (select count(*) from public.season_squads where team_id = t and is_current) = 12, 'danh sách rỗng không làm cả đội rời đi';

  -- Nguồn không ưu tiên không được tạo đội.
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
    select 'season', entity_id, 'api-football', '39:2026' from public.provider_ids where provider = 'football-data-org' and entity_type = 'season' and provider_key = '2021:2026';
  r := public.ingest_squad('api-football', '39:2026', squad);
  assert (r ->> 'queued')::boolean and (select count(*) from public.teams where name_en = 'Đội Một') = 1, 'nguồn phụ gặp đội lạ thì chờ duyệt';
  begin
    perform public.ingest_squad('football-data-org', '9:9', squad);
    raise exception 'mùa lạ phải bị từ chối' using errcode = 'P0001';
  exception when no_data_found then null;
  end;

  assert public.ingest_matches('football-data-org', jsonb_build_array(game)) = '{"queued":0,"changed":1}', 'trận mới';
  assert public.ingest_matches('football-data-org', jsonb_build_array(game)) = '{"queued":0,"changed":0}', 'không đổi thì không đếm';
  assert public.ingest_matches('football-data-org', jsonb_build_array(game || '{"status":"finished","score":{"home":1,"away":0},"score_90":{"home":1,"away":0}}',
    game || '{"provider_key":"g2","home":{"key":"la","name":"Lạ"}}')) = '{"queued":1,"changed":1}', 'có tỉ số thì đếm, đội lạ thì xếp hàng';
end $$;
reset role;
set local role anon;
do $$
declare stmt text;
begin
  assert (select count(*) from public.season_squads) > 0, 'người đọc xem được đội hình';
  foreach stmt in array array['select public.ingest_squad(''football-data-org'', ''2021:2026'', ''{}'')', 'select public.ingest_matches(''football-data-org'', ''[]'')',
    'delete from public.season_squads'] loop
    begin
      execute stmt;
      raise exception 'anon không được: %', stmt;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
rollback;
