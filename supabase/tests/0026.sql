-- Tổng số bàn các mùa trước. Giải, đội, cầu thủ là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint; c bigint; se bigint; a bigint; p1 bigint; r jsonb;
  row1 jsonb := '{"player_key":"p26","team_key":"t26a","played":36,"goals":27,"assists":null,"penalties":4}';
begin
  insert into public.sports (slug, name_vi, name_en) values ('mon-mau-26', 'Môn mẫu', 'Sample') returning id into s;
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format) values (s, 'giai-mau-26', 'sample-26', 'G', 'G', 'league') returning id into c;
  insert into public.seasons (competition_id, label, start_date, end_date) values (c, '2027', '2027-01-01', '2099-12-31') returning id into se;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-a26', 'team-a26', 'A', 'A') returning id into a;
  insert into public.players (slug, full_name) values ('cau-thu-26', 'Cầu Thủ Mẫu') returning id into p1;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values
    ('season', se, 'football-data-org', '26:2027'), ('team', a, 'football-data-org', 't26a'), ('player', p1, 'football-data-org', 'p26');

  r := public.ingest_past_scorers('football-data-org', '26:2027', 2025, jsonb_build_array(row1, '{"player_key":"la","team_key":"t26a","played":1,"goals":1}'::jsonb));
  assert r = '{"added":1,"unchanged":0,"skipped":1}'::jsonb, 'ghi cầu thủ đã biết, bỏ cầu thủ lạ: ' || r;
  r := public.ingest_past_scorers('football-data-org', '26:2027', 2025, jsonb_build_array(row1 || '{"goals":99}'));
  assert r = '{"added":0,"unchanged":1,"skipped":0}'::jsonb, 'mùa đã có thì giữ nguyên: ' || r;
  assert (select competition_id = c and team_id = a and played = 36 and goals = 27 and penalties = 4 and assists is null from public.player_past_seasons where player_id = p1 and season_year = 2025), 'ghi đúng số';
  -- Mùa khác là dòng khác; đội mùa đó không còn trong kho thì để trống đội.
  r := public.ingest_past_scorers('football-data-org', '26:2027', 2024, jsonb_build_array(row1 || '{"team_key":"doi-da-roi","goals":10}'));
  assert r ->> 'added' = '1' and (select team_id is null and goals = 10 from public.player_past_seasons where player_id = p1 and season_year = 2024), 'đội lạ thì để trống';

  begin
    update public.player_past_seasons set goals = 1 where player_id = p1;
    raise exception 'bảng chỉ-thêm phải chặn sửa' using errcode = 'P0001';
  exception when others then
    if sqlstate = 'P0001' then raise; end if;
  end;
  begin
    perform public.ingest_past_scorers('football-data-org', 'khong-co', 2025, '[]');
    raise exception 'mùa lạ phải báo lỗi' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
end $$;
reset role;
do $$
begin
  assert has_table_privilege('anon', 'public.player_past_seasons', 'select') and not has_table_privilege('anon', 'public.player_past_seasons', 'insert'), 'người đọc chỉ được đọc';
  assert not has_function_privilege('anon', 'public.ingest_past_scorers(text, text, int, jsonb)', 'execute'), 'người đọc không gọi được hàm ghi';
end $$;
rollback;
