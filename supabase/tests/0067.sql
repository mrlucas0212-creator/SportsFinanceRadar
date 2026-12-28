-- 0067: mốc của trận tự ghi khi tỉ số đổi. Đội và trận là giả, hoàn tác sau khi thử.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select id from public.seasons order by id limit 1);
  a bigint; b bigint; m bigint; got text;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'moc-a', 'moc-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'moc-b', 'moc-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, now(), 'moc-1', 'moc-1') returning id into m;
  update public.matches set kickoff_confirmed = true where id = m;
  update public.matches set status = 'live' where id = m; -- chưa có tỉ số: chưa ghi
  update public.matches set home_score = 0, away_score = 0 where id = m;
  update public.matches set home_score = 0, away_score = 0 where id = m; -- không đổi: không ghi
  update public.matches set home_score = 1 where id = m;
  update public.matches set status = 'halftime' where id = m;
  update public.matches set status = 'live', home_score = 0 where id = m;
  update public.matches set status = 'finished', away_score = 2 where id = m;
  update public.matches set round = '3' where id = m;
  select string_agg(status || ' ' || home_score || '-' || away_score, ', ' order by id) into got from public.match_moments where match_id = m;
  assert got = 'live 0-0, live 1-0, halftime 1-0, live 0-0, finished 0-2', got;
  assert has_table_privilege('anon', 'public.match_moments', 'SELECT') and not has_table_privilege('anon', 'public.match_moments', 'INSERT'), 'khách chỉ được đọc';
  assert not has_table_privilege('service_role', 'public.match_moments', 'UPDATE') and not has_table_privilege('service_role', 'public.match_moments', 'DELETE'), 'không ai sửa, xoá mốc đã ghi';
end $$;
rollback;
