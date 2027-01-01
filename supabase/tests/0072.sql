-- Tỉ số nhanh: nguồn chậm không kéo lùi, trận xong theo nguồn chính, trạng thái lạ thì nhả. Dữ liệu là giả. Hoàn tác khi xong.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, x, x, x, x from public.sports, unnest(array['tn-a', 'tn-b']) x where slug = 'football';
select public.set_live_key(encode(sha256('khoa-tn'), 'hex'));
do $$
declare m1 bigint; j jsonb; s text;
begin
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en)
    select s.id, (select id from public.teams where slug_vi = 'tn-a'), (select id from public.teams where slug_vi = 'tn-b'), now() - interval '10 minutes', true, 'tn-1', 'tn-1'
    from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league' and s.label = '2026/27' returning id into m1;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('match', m1, 'highlightly', '7001');
  insert into public.match_details (match_id, source_key, lineups, lineups_at) values (m1, 'highlightly', '{}', now());
  delete from public.detail_calls;

  -- Nguồn chính chưa báo bóng lăn thì vẫn hỏi.
  j := public.detail_plan(now()); assert j ->> 'kind' = 'detail' and (j ->> 'match_id')::bigint = m1, coalesce(j::text, 'null');
  assert public.detail_save('khoa-tn', 'detail', m1, '{"events": [], "phase": "live", "score": [1, 0]}') = 1, 'ghi';
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live10', s;

  update public.matches set status = 'live', home_score = 0, away_score = 0 where id = m1;
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live10', 'nguồn chậm kéo lùi: ' || s;
  update public.matches set status = 'scheduled', home_score = null, away_score = null where id = m1;
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live10', 'nguồn chậm chưa thấy bóng lăn: ' || s;
  assert (select count(*) from public.match_moments where match_id = m1) = 1, 'chỉ một mốc';

  -- Bàn bị huỷ: nguồn nhanh tự lùi được, nhưng phải nói hai lần (0074): lần đầu có thể chỉ là bản cũ.
  perform public.detail_save('khoa-tn', 'detail', m1, '{"events": [], "phase": "live", "score": [0, 0]}');
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live10', 'tin ngay bản cũ: ' || s;
  update public.live_fast set drop_at = now() - interval '30 seconds' where match_id = m1;
  perform public.detail_save('khoa-tn', 'detail', m1, '{"events": [], "phase": "halftime", "score": [0, 0]}');
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'halftime00', s;

  -- Quá mười hai phút không nghe nguồn nhanh thì theo nguồn chính.
  update public.live_fast set at = now() - interval '13 minutes' where match_id = m1;
  update public.matches set status = 'live', home_score = 0, away_score = 1 where id = m1;
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'live01', s;

  -- Trạng thái lạ thì nhả quyền ngay.
  perform public.detail_save('khoa-tn', 'detail', m1, '{"events": [], "phase": "live", "score": [1, 1]}');
  perform public.detail_save('khoa-tn', 'detail', m1, '{"events": []}');
  assert not exists (select 1 from public.live_fast where match_id = m1), 'nhả';

  -- Trận xong theo nguồn chính, sau đó nguồn nhanh không đổi được nữa.
  perform public.detail_save('khoa-tn', 'detail', m1, '{"events": [], "phase": "live", "score": [1, 1]}');
  update public.matches set status = 'finished', home_score = 2, away_score = 1 where id = m1;
  perform public.detail_save('khoa-tn', 'detail', m1, '{"events": [], "phase": "live", "score": [9, 9]}');
  select status || home_score || away_score into s from public.matches where id = m1; assert s = 'finished21', s;
end $$;
set local role anon;
do $$ begin
  begin perform 1 from public.live_fast; raise exception 'khách đọc được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
rollback;
