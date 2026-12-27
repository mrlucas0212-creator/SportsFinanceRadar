-- Kết quả không lùi, và xác suất cả mùa mỗi ngày một điểm. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; r public.matches; q bigint; o bigint; v bigint; n int;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-a', 'doi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-b', 'doi-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en, status) values (season, a, b, now() - interval '2 hours', 'doi-1', 'doi-1', 'live') returning id into m;
  update public.matches set status = 'finished', home_score = 2, away_score = 0 where id = m;

  -- Nguồn trả nhầm về chưa đá, rồi đang đá: giữ nguyên, ghi một dòng.
  update public.matches set status = 'scheduled', home_score = null, away_score = null, kickoff_confirmed = false where id = m;
  update public.matches set status = 'live', home_score = 1, away_score = 0 where id = m;
  select * into r from public.matches where id = m;
  assert r.status = 'finished' and r.home_score = 2 and r.away_score = 0 and r.kickoff_confirmed, 'kết quả bị lùi';
  select count(*) into n from public.match_revisions where match_id = m and kind = 'refused';
  assert n = 1, format('cần đúng một dòng từ chối, có %s', n);

  -- Vẫn cho: sửa tỉ số, hoãn, đá lại ở tương lai.
  update public.matches set home_score = 2, away_score = 1 where id = m;
  assert (select away_score from public.matches where id = m) = 1, 'không sửa được tỉ số';
  update public.matches set status = 'scheduled', home_score = null, away_score = null, kickoff_at = now() + interval '20 days' where id = m;
  assert (select status from public.matches where id = m) = 'scheduled', 'không cho đá lại';
  update public.matches set status = 'finished', home_score = 0, away_score = 0, kickoff_at = now() - interval '3 hours' where id = m;
  update public.matches set status = 'postponed', home_score = null, away_score = null where id = m;
  assert (select status from public.matches where id = m) = 'postponed', 'không cho hoãn';

  -- season_trend: hai lượt trong một ngày thì lấy lượt cuối; mỗi ngày một điểm.
  insert into public.model_versions (engine, version, status) values ('season_sim', 'thu-0061', 'retired') returning id into v;
  insert into public.questions (kind, domain, season_id, slug_vi, slug_en, title_vi, title_en) values ('title', 'sports', season, 'thu-vo-dich', 'thu-title', 'Thử', 'Test') returning id into q;
  insert into public.question_outcomes (question_id, team_id) values (q, a) returning id into o;
  insert into public.probability_history (outcome_id, model_version_id, as_of, probability) values
    (o, v, '2030-01-01T10:00Z', 0.10), (o, v, '2030-01-01T20:00Z', 0.20), (o, v, '2030-01-02T09:00Z', 0.30);
  assert (select array_agg(t.probability order by t.as_of) from public.season_trend(season, 'title', array[a, b]) t) = array[0.20, 0.30]::numeric[], 'sai điểm theo ngày';
  assert (select count(*) from public.season_trend(season, 'title', (select array_agg(g) from generate_series(1, 21) g))) = 0, 'không giới hạn số đội';
  assert not has_function_privilege('anon', 'public.keep_match_result()', 'EXECUTE'), 'khách gọi được hàm giữ kết quả';
end $$;
rollback;
