-- Chốt tạm theo nguồn nhanh rồi đối chiếu với nguồn chính. Dữ liệu là giả. Hoàn tác khi xong.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, x, x, x, x from public.sports, unnest(array['ct-a', 'ct-b', 'ct-c', 'ct-d', 'ct-e', 'ct-f']) x where slug = 'football';
create function pg_temp.tran(h text, a text, ended interval, hs int, aw int, goals jsonb) returns bigint language plpgsql as $$
declare m bigint;
begin
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en, status, home_score, away_score)
    select x.id, (select id from public.teams where slug_vi = h), (select id from public.teams where slug_vi = a), now() - ended - interval '115 minutes', true, h || a, h || a, 'live', hs, aw
    from public.seasons x join public.competitions c on c.id = x.competition_id where c.slug_en = 'premier-league' and x.label = '2026/27' returning id into m;
  insert into public.match_details (match_id, source_key, events, ended_at) values (m, 'highlightly', goals, now() - ended);
  insert into public.live_fast (match_id, status, home_score, away_score, at) values (m, 'live', hs, aw, now() - ended);
  return m;
end $$;
do $$
declare ok bigint; soon bigint; odd bigint; r jsonb; g jsonb := '[{"t":"goal","s":"home","m":10},{"t":"own","s":"home","m":20},{"t":"penalty","s":"away","m":30},{"t":"missed","s":"away","m":31}]';
begin
  ok := pg_temp.tran('ct-a', 'ct-b', interval '6 hours 5 minutes', 2, 1, g);
  soon := pg_temp.tran('ct-c', 'ct-d', interval '5 hours 50 minutes', 2, 1, g);
  odd := pg_temp.tran('ct-e', 'ct-f', interval '7 hours', 3, 1, g);
  r := public.settle_fast();
  assert r -> 'settled' = to_jsonb(array[ok]) and r -> 'held' = to_jsonb(array[odd]), 'chốt đúng trận đủ chắc: ' || r;
  assert (select status = 'finished' and extra -> 'score_90' = '{"home": 2, "away": 1}' from public.matches where id = ok), 'đã chốt';
  assert (select bool_and(status = 'live') from public.matches where id in (soon, odd)), 'chưa đủ giờ hay thiếu bàn thì giữ nguyên';
  r := public.settle_fast();
  assert r -> 'settled' = '[]' and r -> 'matched' = '[]' and r -> 'differed' = '[]', 'chạy lại không làm gì thêm: ' || r;
  -- Nguồn chính còn báo đang đá: chưa đối chiếu.
  insert into public.match_reports (match_id, source_key, kickoff_at, status, home_score, away_score) select id, 'football-data-org', kickoff_at, 'live', 2, 1 from public.matches where id = ok;
  r := public.settle_fast();
  assert (select official_at is null from public.fast_results where match_id = ok), 'vẫn chờ';
  -- Nguồn chính về và khác: việc nạp đổi kết quả, sổ ghi là lệch, lịch sử sửa kết quả có một dòng.
  update public.match_reports set status = 'finished', home_score = 2, away_score = 2 where match_id = ok;
  update public.matches set away_score = 2, extra = extra || '{"score_90": {"home": 2, "away": 2}}' where id = ok;
  r := public.settle_fast();
  assert r -> 'differed' = jsonb_build_array(jsonb_build_object('id', ok, 'fast', '2-1', 'official', '2-2')), 'lệch: ' || r;
  assert (select home_score = 2 and away_score = 1 and official_away = 2 from public.fast_results where match_id = ok), 'giữ cả hai con số';
  assert exists (select 1 from public.match_revisions where match_id = ok and kind = 'result'), 'có dấu vết sửa kết quả';
  -- Trận còn lại đủ giờ, rồi nguồn chính báo khớp.
  update public.match_details set ended_at = now() - interval '6 hours' where match_id = soon;
  assert public.settle_fast() -> 'settled' = to_jsonb(array[soon]), 'tới giờ thì chốt';
  insert into public.match_reports (match_id, source_key, kickoff_at, status, home_score, away_score) select id, 'football-data-org', kickoff_at, 'finished', 2, 1 from public.matches where id = soon;
  assert public.settle_fast() -> 'matched' = to_jsonb(array[soon]), 'khớp';
end $$;
-- Khách đọc được sổ, không gọi được hàm, không ghi được.
set local role anon;
do $$ begin
  assert (select count(*) from public.fast_results where official_at is not null) >= 2;
  begin perform public.settle_fast(); raise exception 'khách gọi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin insert into public.fast_results (match_id, home_score, away_score) values (1, 0, 0); raise exception 'khách ghi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
rollback;
