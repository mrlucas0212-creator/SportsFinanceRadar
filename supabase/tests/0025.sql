-- Kết quả các mùa trước. Giải và đội là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint; c bigint; se bigint; a bigint; b bigint; r jsonb;
  row1 jsonb := '{"key":"m25-1","year":2025,"played_on":"2025-09-01","home_key":"t25a","away_key":"t25b","home_score":2,"away_score":1}';
begin
  insert into public.sports (slug, name_vi, name_en) values ('mon-mau-25', 'Môn mẫu', 'Sample') returning id into s;
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format) values (s, 'giai-mau-25', 'sample-25', 'G', 'G', 'league') returning id into c;
  insert into public.seasons (competition_id, label, start_date, end_date) values (c, '2027', '2027-01-01', '2099-12-31') returning id into se;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-a25', 'team-a25', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-b25', 'team-b25', 'B', 'B') returning id into b;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values
    ('season', se, 'football-data-org', '25:2027'), ('team', a, 'football-data-org', 't25a'), ('team', b, 'football-data-org', 't25b');

  r := public.ingest_past_results('football-data-org', '25:2027', jsonb_build_array(row1, row1 || '{"key":"m25-2","away_key":"doi-da-roi-giai"}'));
  assert r = '{"added":1,"unchanged":0,"skipped":1}'::jsonb, 'ghi trận giữa hai đội đã biết, bỏ trận có đội lạ: ' || r;
  r := public.ingest_past_results('football-data-org', '25:2027', jsonb_build_array(row1));
  assert r = '{"added":0,"unchanged":1,"skipped":0}'::jsonb, 'gọi lại không thêm dòng: ' || r;
  assert (select competition_id = c and season_year = 2025 and played_on = date '2025-09-01' and home_team_id = a and away_team_id = b and home_score = 2 and away_score = 1 from public.past_results where provider_key = 'm25-1'), 'ghi đúng giải, mùa, ngày, đội, tỉ số';

  begin
    update public.past_results set home_score = 9 where provider_key = 'm25-1';
    raise exception 'bảng chỉ-thêm phải chặn sửa' using errcode = 'P0001';
  exception when others then
    if sqlstate = 'P0001' then raise; end if;
  end;
  begin
    perform public.ingest_past_results('football-data-org', 'khong-co', '[]');
    raise exception 'mùa lạ phải báo lỗi' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
end $$;
reset role;

-- Người đọc: đọc được khi nguồn đã duyệt hiển thị, không ghi được, không gọi được hàm ghi.
do $$
begin
  assert has_table_privilege('anon', 'public.past_results', 'select') and not has_table_privilege('anon', 'public.past_results', 'insert'), 'người đọc chỉ được đọc';
  assert not has_function_privilege('anon', 'public.ingest_past_results(text, text, jsonb)', 'execute'), 'người đọc không gọi được hàm ghi';
end $$;
update public.data_sources set may_display = false where key = 'football-data-org';
set local role anon;
do $$ begin assert (select count(*) from public.past_results where provider_key = 'm25-1') = 0, 'nguồn chưa duyệt thì người đọc không thấy'; end $$;
reset role;
update public.data_sources set may_display = true where key = 'football-data-org';
set local role anon;
do $$ begin assert (select count(*) from public.past_results where provider_key = 'm25-1') = 1, 'nguồn đã duyệt thì thấy'; end $$;
reset role;
rollback;
