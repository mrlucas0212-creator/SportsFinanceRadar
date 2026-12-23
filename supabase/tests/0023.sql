-- Số liệu ghi bàn. Giải, đội, cầu thủ là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint; c bigint; se bigint; a bigint; b bigint; p1 bigint; r jsonb;
  row1 jsonb := '{"player_key":"p23","team_key":"t23a","played":10,"goals":7,"assists":null,"penalties":2}';
begin
  insert into public.sports (slug, name_vi, name_en) values ('mon-mau-23', 'Môn mẫu', 'Sample') returning id into s;
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format) values (s, 'giai-mau-23', 'sample-23', 'G', 'G', 'league') returning id into c;
  insert into public.seasons (competition_id, label, start_date, end_date) values (c, '2027', '2027-01-01', '2099-12-31') returning id into se;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-a23', 'team-a23', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-b23', 'team-b23', 'B', 'B') returning id into b;
  insert into public.players (slug, full_name) values ('cau-thu-23', 'Cầu Thủ Mẫu') returning id into p1;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values
    ('season', se, 'football-data-org', '23:2027'), ('team', a, 'football-data-org', 't23a'), ('team', b, 'football-data-org', 't23b'), ('player', p1, 'football-data-org', 'p23');

  r := public.ingest_scorers('football-data-org', '23:2027', jsonb_build_array(row1, '{"player_key":"la","team_key":"t23a","played":1,"goals":1}'::jsonb));
  assert r = '{"added":1,"unchanged":0,"skipped":1}'::jsonb, 'ghi cầu thủ đã biết, bỏ qua cầu thủ lạ: ' || r;
  r := public.ingest_scorers('football-data-org', '23:2027', jsonb_build_array(row1));
  assert r = '{"added":0,"unchanged":1,"skipped":0}'::jsonb, 'số không đổi thì không thêm dòng: ' || r;
  -- Ghi thêm bàn: thêm một dòng mới, dòng cũ còn nguyên (lịch sử theo thời gian).
  r := public.ingest_scorers('football-data-org', '23:2027', jsonb_build_array(row1 || '{"played":11,"goals":9}'));
  assert r ->> 'added' = '1', 'số đổi thì thêm dòng';
  assert (select count(*) from public.player_season_stats where player_id = p1) = 2, 'giữ cả hai lần chụp';
  assert (select goals = 9 and played = 11 and penalties = 2 and assists is null from public.current_player_season_stats where player_id = p1), 'khung nhìn lấy lần mới nhất';
  -- Chuyển đội giữa mùa cũng là một thay đổi.
  r := public.ingest_scorers('football-data-org', '23:2027', jsonb_build_array(row1 || '{"played":11,"goals":9,"team_key":"t23b"}'));
  assert r ->> 'added' = '1' and (select team_id from public.current_player_season_stats where player_id = p1) = b, 'đổi đội';

  begin
    update public.player_season_stats set goals = 99 where player_id = p1;
    raise exception 'bảng chỉ-thêm phải chặn sửa' using errcode = 'P0001';
  exception when others then
    if sqlstate = 'P0001' then raise; end if;
  end;
  begin
    perform public.ingest_scorers('football-data-org', 'khong-co', '[]');
    raise exception 'mùa lạ phải báo lỗi' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
end $$;
reset role;
do $$
begin
  assert not has_function_privilege('anon', 'public.ingest_scorers(text, text, jsonb)', 'execute'), 'người đọc không gọi được hàm ghi';
  assert has_table_privilege('anon', 'public.current_player_season_stats', 'select') and not has_table_privilege('anon', 'public.player_season_stats', 'insert'), 'người đọc chỉ được đọc';
end $$;
rollback;
