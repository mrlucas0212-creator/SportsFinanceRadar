-- Đa nguồn và tài chính. Đội, tỉ số, giá trị đều là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint; c bigint; se bigint; a bigint; b bigint; m bigint; stamp timestamptz; ind bigint; q bigint;
  base jsonb := '{"provider_key":"100","competition":{"key":"9","name":"Giải Mẫu"},"season_key":"2027","round":"1",
    "home":{"key":"h1","name":"Đội A"},"away":{"key":"a1","name":"Đội B"},"kickoff_at":"2027-03-20T12:15:00Z",
    "status":"finished","minute":null,"score":{"home":2,"away":1},"score_90":{"home":2,"away":1}}';
begin
  insert into public.sports (slug, name_vi, name_en) values ('mon-mau', 'Môn mẫu', 'Sample') returning id into s;
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format) values (s, 'giai-mau-4', 'sample-4', 'G', 'G', 'league') returning id into c;
  insert into public.seasons (competition_id, label, start_date, end_date) values (c, '2027', '2027-01-01', '2027-12-31') returning id into se;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-a4', 'team-a4', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-b4', 'team-b4', 'B', 'B') returning id into b;

  assert public.ingest_match('api-football', base) = 'queued', 'chưa biết đội thì vào hàng đợi';
  assert (select count(*) from public.entity_review_queue where status = 'open') = 3, 'một mùa và hai đội chờ duyệt';
  assert not exists (select 1 from public.matches where season_id = se), 'không tự tạo trận';

  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values
    ('season', se, 'api-football', '9:2027'), ('team', a, 'api-football', 'h1'), ('team', b, 'api-football', 'a1'),
    ('season', se, 'football-data-org', '9:2027'), ('team', a, 'football-data-org', 'h1'), ('team', b, 'football-data-org', 'a1');
  assert public.ingest_match('api-football', base) = 'saved', 'lưu được';
  select id, updated_at into m, stamp from public.matches where season_id = se;
  perform public.ingest_match('api-football', base);
  assert (select count(*) from public.matches where season_id = se) = 1, 'chạy lại không sinh trận trùng';

  -- Nguồn thứ hai: mã khác, giờ lệch một chút, tỉ số khác.
  insert into public.source_priorities values (c, 'football-data-org', 1), (c, 'api-football', 2);
  perform public.ingest_match('football-data-org', base || '{"provider_key":"zz","kickoff_at":"2027-03-20T12:00:00Z","score":{"home":3,"away":1}}');
  assert (select count(*) from public.matches where season_id = se) = 1, 'hai nguồn cùng một trận';
  assert (select home_score from public.matches where id = m) = 3, 'theo nguồn ưu tiên';
  assert (select count(*) from public.entity_review_queue where entity_type = 'match_conflict' and status = 'open') = 1, 'lệch tỉ số thì báo';
  perform public.ingest_match('api-football', base || '{"score":{"home":3,"away":1}}');
  assert not exists (select 1 from public.entity_review_queue where entity_type = 'match_conflict' and status = 'open'), 'khớp lại thì tự đóng';
  -- Trận lượt sau của cùng cặp đấu là trận khác.
  perform public.ingest_match('api-football', base || '{"provider_key":"101","kickoff_at":"2027-06-20T12:15:00Z"}');
  assert (select count(*) from public.matches where season_id = se) = 2, 'cách nhau lâu là trận khác';

  -- Tài chính.
  insert into public.indicators (slug_vi, slug_en, name_vi, name_en, description_vi, description_en, unit, decimals, frequency, source_key, provider_key)
    values ('ti-gia-mau', 'sample-rate', 'Tỉ giá mẫu', 'Sample rate', '-', '-', 'USD', 4, 'daily', 'worldbank', 'K') returning id into ind;
  assert public.ingest_observations('worldbank', 'K', '[{"period":"2027-01-04","value":1.1},{"period":"2027-01-05","value":1.2}]') = 2, 'ghi mới';
  assert public.ingest_observations('worldbank', 'K', '[{"period":"2027-01-04","value":1.10},{"period":"2027-01-05","value":1.25}]') = 1, 'chỉ ghi giá trị đã đổi';
  assert (select array_agg(value order by period) from public.current_observations where indicator_id = ind) = array[1.1, 1.25], 'giá trị hiện hành là dòng mới nhất';
  begin
    perform public.ingest_observations('worldbank', 'la', '[]');
    raise exception 'chỉ số lạ phải bị từ chối' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
  insert into public.questions (kind, domain, indicator_id, closes_at, resolution_rule_vi, resolution_rule_en, slug_vi, slug_en, title_vi, title_en)
    values ('threshold', 'finance', ind, '2027-03-31Z', 'theo nguồn', 'per source', 'cau-hoi-tc', 'fin-q', 'Q', 'Q') returning id into q;
  insert into public.question_outcomes (question_id, threshold) values (q, 1.1), (q, 1.2);
  begin
    insert into public.questions (kind, domain, slug_vi, slug_en, title_vi, title_en) values ('threshold', 'finance', 'x', 'x', 'x', 'x');
    raise exception 'câu hỏi thiếu luật chốt phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    update public.data_sources set may_display = true where key = 'worldbank';
    raise exception 'chưa đọc điều khoản thì không được bật hiển thị' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    delete from public.observations;
    raise exception 'số liệu là chỉ-thêm' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
do $$
declare
  stmt text;
begin
  assert (select count(*) from public.observations) = 0, 'nguồn chưa duyệt thì không hiện';
  assert (select count(*) from public.current_observations) = 0, 'view không lách được quyền';
  assert (select array_agg(distinct source_key order by source_key) from public.indicators) = array['bls', 'ecb', 'nyfed', 'ustreasury'], 'thấy chỉ số của nguồn đã duyệt, không thấy của nguồn chưa duyệt';
  assert not exists (select 1 from public.data_sources where may_display and attribution is null), 'nguồn được hiện phải có câu ghi nguồn';
  foreach stmt in array array['select 1 from public.match_reports', 'select 1 from public.entity_review_queue',
    'select public.ingest_match(''worldbank'', ''{}'')', 'select public.ingest_observations(''worldbank'', ''K'', ''[]'')'] loop
    begin
      execute stmt;
      raise exception 'anon không được: %', stmt;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
update public.data_sources set may_display = true, terms_checked_at = '2027-01-01' where key = 'worldbank';
set local role anon;
do $$ begin
  assert (select count(*) from public.observations) = 3, 'nguồn đã duyệt thì hiện';
  assert (select count(*) from public.current_observations) = 2, 'người đọc xem được giá trị hiện hành';
  assert (select array_agg(key order by key) from public.data_sources where may_display) = array['bls', 'ecb', 'football-data-org', 'highlightly', 'nyfed', 'ustreasury', 'wikidata', 'worldbank'], 'chỉ các nguồn đã duyệt được hiện';
end $$;
reset role;
rollback;
