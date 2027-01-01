-- Lịch hỏi chi tiết trận: thứ tự việc, hạn ngày, ghép mã, quyền. Dữ liệu là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, x, x, x, x from public.sports, unnest(array['ct-a', 'ct-b', 'ct-c', 'ct-d']) x where slug = 'football';
insert into public.provider_ids (entity_type, entity_id, provider, provider_key) select 'team', id, 'highlightly', case slug_vi when 'ct-a' then '901' when 'ct-b' then '902' when 'ct-c' then '903' else '904' end from public.teams where slug_vi like 'ct-_';
select public.set_live_key(encode(sha256('khoa-ct'), 'hex'));
do $$
declare season bigint; m1 bigint; m2 bigint; t0 timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc' + interval '15 hours'; j jsonb; i integer;
begin
  delete from public.detail_calls;
  select s.id into season from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league' and s.label = '2026/27';
  assert (select count(*) from public.detail_leagues) = 10, 'đủ mười giải';
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en)
    select season, (select id from public.teams where slug_vi = 'ct-a'), (select id from public.teams where slug_vi = 'ct-b'), t0, true, 'ct-1', 'ct-1' returning id into m1;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en)
    select season, (select id from public.teams where slug_vi = 'ct-c'), (select id from public.teams where slug_vi = 'ct-d'), t0, true, 'ct-2', 'ct-2' returning id into m2;
  update public.matches set kickoff_confirmed = true where id in (m1, m2);

  assert public.detail_plan(t0 - interval '3 hours') is null, 'còn sớm thì không hỏi';
  j := public.detail_plan(t0 - interval '70 minutes');
  assert j ->> 'kind' = 'find' and j ->> 'league' = '33973' and (j ->> 'used')::int = 1, j::text;
  assert public.detail_plan(t0 - interval '69 minutes') is null, 'một lượt tìm cho cả giải';
  -- Ghép đúng hai đội, đúng sân; đảo sân và đội lạ thì không.
  assert public.detail_save('khoa-ct', 'find', null, jsonb_build_array(jsonb_build_object('key', '5001', 'home', '901', 'away', '902', 'at', t0), jsonb_build_object('key', '5002', 'home', '904', 'away', '903', 'at', t0), jsonb_build_object('key', '5003', 'home', '1', 'away', '2', 'at', t0))) = 1, 'ghép một trận';
  assert public.detail_save('khoa-ct', 'find', null, jsonb_build_array(jsonb_build_object('key', '5009', 'home', '901', 'away', '902', 'at', t0))) = 0, 'đã ghép thì giữ nguyên';
  update public.matches set kickoff_confirmed = false where id = m2; -- từ đây chỉ còn một trận

  assert public.detail_plan(t0 - interval '60 minutes') is null, 'chưa tới lúc có đội hình';
  j := public.detail_plan(t0 - interval '20 minutes');
  assert j ->> 'kind' = 'lineups' and j ->> 'key' = '5001', j::text;
  -- Chỉ nhận dữ liệu cho việc vừa giao.
  update public.detail_calls set at = now() where kind = 'lineups';
  assert public.detail_save('khoa-ct', 'detail', m1, '{"events": []}') = 0, 'chưa giao việc này';
  assert public.detail_save('khoa-ct', 'lineups', m1, '{"home": {"rows": []}, "away": {"rows": []}}') = 1, 'ghi đội hình';

  update public.matches set status = 'live', home_score = 0, away_score = 0 where id = m1;
  update public.match_moments set at = t0 + interval '2 minutes' where match_id = m1;
  j := public.detail_plan(t0 + interval '10 minutes'); assert j ->> 'kind' = 'detail', 'còn dư thì hỏi đều';
  assert public.detail_plan(t0 + interval '10 minutes 20 seconds') is null, 'vừa hỏi xong';
  update public.matches set home_score = 1 where id = m1;
  update public.match_moments set at = t0 + interval '13 minutes' where match_id = m1 and home_score = 1;
  j := public.detail_plan(t0 + interval '13 minutes'); assert j ->> 'kind' = 'detail', 'có bàn thì hỏi ngay';
  assert public.detail_plan(t0 + interval '13 minutes 20 seconds') is null, 'mỗi bàn một lượt';

  -- Sát hạn: việc thêm dừng, việc chính vẫn chạy, hết hạn thì thôi.
  insert into public.detail_calls (at, kind, league_key, day) select t0, 'find', '0', t0::date from generate_series(1, public.detail_cap() - 1 - (select count(*)::int from public.detail_calls));
  update public.matches set home_score = 2 where id = m1;
  update public.match_moments set at = t0 + interval '50 minutes' where match_id = m1 and home_score = 2;
  assert public.detail_plan(t0 + interval '51 minutes') is null, 'giữ lượt cuối cho sau trận';
  update public.matches set status = 'finished' where id = m1;
  update public.match_moments set at = t0 + interval '115 minutes' where match_id = m1 and status = 'finished';
  j := public.detail_plan(t0 + interval '116 minutes'); assert j ->> 'kind' = 'detail' and (j ->> 'used')::int = public.detail_cap(), coalesce(j::text, 'null');
  assert public.detail_plan(t0 + interval '160 minutes') is null, 'hết hạn ngày';
  delete from public.detail_calls where league_key = '0';
  j := public.detail_plan(t0 + interval '160 minutes'); assert j ->> 'kind' = 'detail', 'xem lại một lần';

  update public.detail_calls set at = now() where kind = 'detail' and match_id = m1;
  assert public.detail_save('khoa-ct', 'detail', m1, '{"events": [{"m": 1}], "stats": {"on": [1, 2]}, "shots": null, "clock": 90}') = 1, 'ghi chi tiết';
  assert public.detail_save('khoa-ct', 'detail', m1, '{"events": [], "stats": null}') = 1, 'ghi lại';
  assert (select stats ->> 'on' = '[1, 2]' and clock = 90 and lineups is not null and events = '[]' from public.match_details where match_id = m1), 'phần nguồn không trả thì giữ bản cũ';
end $$;

set local role anon;
do $$ begin
  begin perform public.detail_next('sai'); raise exception 'khoá sai mà lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.detail_save(null, 'find', null, '[]'); raise exception 'thiếu khoá mà lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.detail_plan(now()); raise exception 'khách gọi được lịch' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.detail_calls; raise exception 'khách đọc được sổ' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin insert into public.match_details (match_id, source_key) values (1, 'highlightly'); raise exception 'khách ghi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  assert (select count(*) from public.match_details) = 1, 'khách đọc được chi tiết';
end $$;
reset role;
update public.data_sources set may_display = false where key = 'highlightly';
set local role anon;
do $$ begin assert (select count(*) from public.match_details) = 0, 'tắt nguồn thì ẩn'; end $$;
reset role;
rollback;
