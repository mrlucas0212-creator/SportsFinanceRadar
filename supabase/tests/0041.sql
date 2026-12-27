-- Sổ sửa đổi trận và sổ vấn đề dữ liệu. Đội, trận là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; m2 bigint; r jsonb;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'so-a', 'so-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'so-b', 'so-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, now() + interval '1 day', 'so-1', 'so-1') returning id into m;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, b, a, now() + interval '9 days', 'so-2', 'so-2') returning id into m2;

  -- Việc bình thường không sinh dòng: dời giờ trận chưa có dự đoán, trận đá xong có kết quả.
  update public.matches set kickoff_at = kickoff_at + interval '1 hour' where id = m2;
  update public.matches set status = 'finished', home_score = 1, away_score = 0 where id = m;
  update public.matches set minute = 90 where id = m;
  assert (select count(*) from public.match_revisions where match_id in (m, m2)) = 0, 'việc bình thường không ghi sổ';
  -- Nguồn sửa tỉ số sau khi đã có kết quả, rồi hạ trạng thái.
  update public.matches set home_score = 2 where id = m;
  update public.matches set status = 'postponed', home_score = null, away_score = null where id = m;
  assert (select array_agg(kind || ':' || old_home_score || '>' || coalesce(new_home_score::text, '-') order by id) from public.match_revisions where match_id = m) = array['result:1>2', 'result:2>-'], 'ghi cả hai lần sửa';
  -- Dời giờ trận đã có dự đoán khoá.
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m2, 'mystic', 0.4, 0.3, 0.3);
  update public.matches set kickoff_at = kickoff_at + interval '2 days' where id = m2;
  assert (select kind from public.match_revisions where match_id = m2) = 'kickoff', 'dời giờ sau khi khoá';

  -- Sổ vấn đề: mở, gia hạn, đóng, mở lại.
  r := public.record_data_issues(season, jsonb_build_array(
    jsonb_build_object('check', 'too_close', 'severity', 'warn', 'match_ids', jsonb_build_array(m2, m), 'detail', 'x'),
    jsonb_build_object('check', 'missing_fixture', 'severity', 'warn', 'match_ids', '[]'::jsonb, 'detail', 'y')));
  assert r = '{"opened": 2, "closed": 0}', 'mở hai: ' || r::text;
  assert (select match_ids from public.data_issues where season_id = season and check_key = 'too_close') = array[least(m, m2), greatest(m, m2)], 'mã trận được sắp';
  r := public.record_data_issues(season, jsonb_build_array(jsonb_build_object('check', 'too_close', 'severity', 'warn', 'match_ids', jsonb_build_array(m, m2), 'detail', 'x')));
  assert r = '{"opened": 0, "closed": 1}', 'giữ một, đóng một: ' || r::text;
  r := public.record_data_issues(season, '[]');
  assert r = '{"opened": 0, "closed": 1}' and (select count(*) from public.data_issues where season_id = season and resolved_at is null) = 0, 'hết thì đóng: ' || r::text;
  r := public.record_data_issues(season, jsonb_build_array(jsonb_build_object('check', 'missing_fixture', 'severity', 'error', 'match_ids', '[]'::jsonb, 'detail', 'z')));
  assert r = '{"opened": 1, "closed": 0}', 'mở lại: ' || r::text;
  assert (select reopened = 1 and resolved_at is null and severity = 'error' and detail = 'z' from public.data_issues where season_id = season and check_key = 'missing_fixture'), 'mở lại thì đếm';
  assert (select count(*) from public.data_issues where season_id = season) = 2, 'không sinh dòng trùng';
end $$;
set local role anon;
do $$ begin
  begin perform 1 from public.data_issues; raise exception 'lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  -- Từ 0062 khách đọc được sổ đính chính; ghi thì vẫn không.
  begin delete from public.match_revisions; raise exception 'lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.record_data_issues(1, '[]'); raise exception 'lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
