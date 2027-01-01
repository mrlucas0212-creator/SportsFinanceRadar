-- Bảng tỉ số theo giải: giải nào được hỏi, nhịp theo hạn ngày, bản cũ không kéo lùi tỉ số, quyền. Dữ liệu là giả. Hoàn tác khi xong.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, x, x, x, x from public.sports, unnest(array['bg-a', 'bg-b', 'bg-c', 'bg-d']) x where slug = 'football';
select public.set_live_key(encode(sha256('khoa-bg'), 'hex'));
do $$
declare m1 bigint; m2 bigint; season bigint; j jsonb; s text; t timestamptz := now();
begin
  delete from public.detail_calls; delete from public.live_fast;
  update public.matches set status = 'cancelled' where status in ('scheduled', 'live', 'halftime');
  select x.id into season from public.seasons x join public.competitions c on c.id = x.competition_id where c.slug_en = 'premier-league' and x.label = '2026/27';
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en) select season, (select id from public.teams where slug_vi = 'bg-a'), (select id from public.teams where slug_vi = 'bg-b'), t - interval '20 minutes', true, 'bg-1', 'bg-1' returning id into m1;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('match', m1, 'highlightly', '7401');
  assert public.board_plan(t) = '[]', 'một trận thì lượt chi tiết lo, không hỏi bảng';
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en) select season, (select id from public.teams where slug_vi = 'bg-c'), (select id from public.teams where slug_vi = 'bg-d'), t - interval '20 minutes', true, 'bg-2', 'bg-2' returning id into m2;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('match', m2, 'highlightly', '7402');
  assert public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 1, "away": 0, "clock": 20}]') = 0, 'chưa giao giải này thì không nhận';

  j := public.board_plan(t); assert jsonb_array_length(j) = 1 and j -> 0 ->> 'league' = '33973', j::text;
  assert public.board_plan(t + interval '20 seconds') = '[]', 'chưa tới nhịp';
  assert jsonb_array_length(public.board_plan(t + interval '30 seconds')) = 1, 'còn dư lượt thì nửa phút một lần';

  insert into public.match_details (match_id, source_key) values (m1, 'highlightly');
  assert public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 1, "away": 0, "clock": 20}, {"key": "7402", "phase": "live", "home": 0, "away": 0, "clock": 19}, {"key": "khong-co", "phase": "live", "home": 5, "away": 5, "clock": 1}]') = 2, 'hai trận trong một lượt';
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live10', s;
  assert (select clock = 20 and clock_at is not null from public.match_details where match_id = m1), 'phút đá';

  -- Bản cũ: phút lùi thì bỏ cả câu, kể cả khi tỉ số khác.
  assert public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 2, "away": 0, "clock": 19}]') = 0, 'phút lùi';
  -- Cùng phút mà mất bàn: nghe lần hai mới tin.
  assert public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 0, "away": 0, "clock": 20}]') = 0, 'mất bàn lần đầu';
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live10', s;
  assert (select count(*) from public.match_moments where match_id = m1) = 1, 'không có bàn huỷ giả';
  perform public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 1, "away": 0, "clock": 21}]');
  assert (select drop_at is null from public.live_fast where match_id = m1), 'có lại thì quên lần nghe lẻ';
  perform public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 0, "away": 0, "clock": 21}]');
  update public.live_fast set drop_at = t - interval '30 seconds' where match_id = m1;
  assert public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 0, "away": 0, "clock": 22}]') = 1, 'bàn bị huỷ thật';

  -- Bảng đang chạy thì chi tiết không đổi tỉ số, và chỉ ba phút mới hỏi một lần khi không có gì mới.
  insert into public.detail_calls (at, kind, match_id, league_key) values (t, 'detail', m1, '33973'), (t, 'detail', m2, '33973'), (t, 'lineups', m1, '33973'), (t, 'lineups', m2, '33973');
  perform public.detail_save('khoa-bg', 'detail', m1, '{"events": [], "phase": "live", "score": [3, 3], "clock": 22}');
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live00', 'hai đường cùng ghi: ' || s;
  update public.match_moments set at = t - interval '10 minutes' where match_id in (m1, m2);
  assert public.detail_plan(t + interval '100 seconds') is null, 'đã có bảng lo tỉ số';
  update public.live_fast set board_at = t - interval '5 minutes' where match_id = m1;
  assert (public.detail_plan(t + interval '100 seconds') ->> 'match_id')::bigint = m1, 'bảng hỏng thì chi tiết lo lại';
  -- Trạng thái lạ thì nhả quyền.
  perform public.board_save('khoa-bg', '[{"key": "7402", "phase": null, "home": null, "away": null, "clock": 91}]');
  assert not exists (select 1 from public.live_fast where match_id = m2), 'nhả';
  -- Trận xong rồi thì không đổi nữa.
  update public.matches set status = 'finished', home_score = 2, away_score = 1 where id = m1;
  assert public.board_save('khoa-bg', '[{"key": "7401", "phase": "live", "home": 9, "away": 9, "clock": 90}]') = 0, 'trận đã xong';

  -- Gần hết lượt thì giãn nhịp, sát hạn thì thôi.
  update public.matches set status = 'live', home_score = 0, away_score = 0 where id = m1;
  assert public.detail_pace(t) = interval '25 seconds', 'dư lượt';
  insert into public.detail_calls (at, kind, league_key) select t, 'find', '0' from generate_series(1, public.detail_cap() - 301 - (select count(*)::int from public.detail_calls));
  assert public.detail_pace(t) = interval '110 seconds', 'thiếu lượt';
  insert into public.detail_calls (at, kind, league_key) values (t, 'find', '0');
  assert public.board_plan(t + interval '5 minutes') = '[]' or (t at time zone 'utc')::date <> ((t + interval '5 minutes') at time zone 'utc')::date, 'phần cuối để dành cho đội hình và sau trận';
end $$;
set local role anon;
do $$ begin
  begin perform public.board_next('sai'); raise exception 'khoá sai mà lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.board_save(null, '[]'); raise exception 'thiếu khoá mà lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.fast_apply(1, 'live', 1, 0, 1, true); raise exception 'khách ghi thẳng được tỉ số' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.board_plan(now()); raise exception 'khách gọi được lịch' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
rollback;
