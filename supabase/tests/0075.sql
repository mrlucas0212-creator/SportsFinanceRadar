-- Hết trận theo nguồn nhanh: có mốc, bản cũ thì xoá mốc, không đổi kết quả chính thức. Dữ liệu là giả. Hoàn tác khi xong.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, x, x, x, x from public.sports, unnest(array['ht-a', 'ht-b']) x where slug = 'football';
select public.set_live_key(encode(sha256('khoa-ht'), 'hex'));
do $$
declare m1 bigint; s text;
begin
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en)
    select x.id, (select id from public.teams where slug_vi = 'ht-a'), (select id from public.teams where slug_vi = 'ht-b'), now() - interval '115 minutes', true, 'ht-1', 'ht-1'
    from public.seasons x join public.competitions c on c.id = x.competition_id where c.slug_en = 'premier-league' and x.label = '2026/27' returning id into m1;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('match', m1, 'highlightly', '7501');
  insert into public.detail_calls (at, kind, match_id, league_key, day) values (now(), 'board', null, '33973', current_date), (now(), 'detail', m1, '33973', current_date);
  insert into public.match_details (match_id, source_key) values (m1, 'highlightly');
  perform public.board_save('khoa-ht', '[{"key": "7501", "phase": "live", "home": 2, "away": 0, "clock": 89, "done": false}]');
  assert (select ended_at is null from public.match_details where match_id = m1), 'còn đá';
  perform public.board_save('khoa-ht', '[{"key": "7501", "phase": "live", "home": 2, "away": 0, "clock": 90, "done": true}]');
  assert (select ended_at is not null from public.match_details where match_id = m1), 'hết trận';
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live20', 'không tự chốt kết quả: ' || s;
  -- Mốc giữ nguyên khi nghe lại; máy tỉ số bản cũ không gửi `done` thì không đổi gì.
  update public.match_details set ended_at = now() - interval '5 minutes' where match_id = m1;
  perform public.board_save('khoa-ht', '[{"key": "7501", "phase": "live", "home": 2, "away": 0, "clock": 90, "done": true}]');
  perform public.board_save('khoa-ht', '[{"key": "7501", "phase": "live", "home": 2, "away": 0, "clock": 90}]');
  perform public.detail_save('khoa-ht', 'detail', m1, '{"events": []}');
  assert (select ended_at = now() - interval '5 minutes' from public.match_details where match_id = m1), 'giữ mốc đầu';
  perform public.detail_save('khoa-ht', 'detail', m1, '{"events": [], "done": false}');
  assert (select ended_at is null from public.match_details where match_id = m1), 'nghe lại là đang đá';
  perform public.detail_save('khoa-ht', 'detail', m1, '{"events": [], "done": true}');
  assert (select ended_at is not null from public.match_details where match_id = m1), 'chi tiết cũng báo được';
end $$;
set local role anon;
do $$ begin
  begin perform public.fast_over(1, true); raise exception 'khách gọi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
rollback;
