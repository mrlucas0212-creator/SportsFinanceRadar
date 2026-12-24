-- Đóng và chấm câu hỏi cả mùa. Giải, đội và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format) select id, 'giai-thu-dong', 'giai-thu-dong', 'G', 'G', 'league' from public.sports where slug = 'football';
insert into public.seasons (competition_id, label, start_date, end_date, rules_source_url, rules)
  select id, '2026/27', '2026-08-01', '2027-05-30', 'https://example.org/', '{"slots":[{"label_key":"title","from_rank":1,"to_rank":1},{"label_key":"relegation","from_rank":3,"to_rank":4}]}' from public.competitions where slug_en = 'giai-thu-dong';
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select s.id, 'dong-' || n, 'dong-' || n, 'D', 'D' from public.sports s, generate_series(1, 4) n where s.slug = 'football';
insert into public.model_versions (engine, version, status, backtest) values ('match', 'thu-dong', 'primary', '{}');
insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select k, s.id, 'thu-dong-' || k, 'thu-dong-' || k, 'T', 'T' from public.seasons s join public.competitions c on c.id = s.competition_id, unnest(array['title', 'relegation']) k where c.slug_en = 'giai-thu-dong';
insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, round, status, home_score, away_score, slug_vi, slug_en)
  select s.id, (select id from public.teams where slug_en = 'dong-1'), (select id from public.teams where slug_en = 'dong-2'), '2026-09-01T12:00:00Z', n::text, case when n = 1 then 'finished' else 'scheduled' end, case when n = 1 then 1 end, case when n = 1 then 0 end, 'thu-dong-' || n, 'thu-dong-' || n
  from public.seasons s join public.competitions c on c.id = s.competition_id, generate_series(1, 2) n where c.slug_en = 'giai-thu-dong';
set local role service_role;
do $$
declare
  s bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'giai-thu-dong');
  m bigint := (select id from public.model_versions where version = 'thu-dong');
  t bigint[] := (select array_agg(id order by slug_en) from public.teams where slug_en like 'dong-%');
  rows jsonb := (select jsonb_agg(jsonb_build_object('kind', k, 'team_id', t[n], 'probability', case when k = 'title' then (array[0.7, 0.2, 0.1, 0.0])[n] else (array[0.0, 0.2, 0.8, 1.0])[n] end)) from unnest(array['title', 'relegation']) k, generate_series(1, 4) n);
  win jsonb := jsonb_build_object('title', jsonb_build_array(t[1]), 'relegation', jsonb_build_array(t[3], t[4]));
begin
  perform public.record_season_forecast(s, m, 7, 1000, repeat('a', 64), rows, '2026-09-08T00:00:00Z');
  perform public.record_season_forecast(s, m, 8, 1000, repeat('b', 64), rows);
  begin
    perform public.resolve_season_questions(s, win);
    raise exception 'còn trận chưa đá thì phải từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  reset role;
  update public.matches set status = 'finished', home_score = 0, away_score = 0 where season_id = s and status = 'scheduled';
  set local role service_role;
  begin
    perform public.resolve_season_questions(s, jsonb_build_object('relegation', jsonb_build_array(t[3])));
    raise exception 'thiếu đội so với luật giải thì phải từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.questions where season_id = s and status = 'open') = 2, 'bị từ chối thì chưa đóng gì';
  assert public.resolve_season_questions(s, win) = 2, 'đóng hai câu hỏi';
  assert (select count(*) from public.question_outcomes o join public.questions q on q.id = o.question_id where q.season_id = s and o.happened) = 3, 'ba đáp án đúng';
  assert (select bool_and(status = 'resolved' and resolved_at is not null) from public.questions where season_id = s), 'trạng thái và giờ đóng';
  assert (select count(*) from public.question_scores where season_id = s) = 4, 'hai câu hỏi × hai lần mô phỏng';
  assert (select brier = 0.035 and brier_base = 0.1875 from public.question_scores where season_id = s and kind = 'title' and recomputed), 'điểm câu vô địch: (0,09+0,04+0,01+0)/4';
  assert (select brier = 0.02 and brier_base = 0.25 and not recomputed from public.question_scores where season_id = s and kind = 'relegation' and not recomputed), 'điểm câu xuống hạng: (0+0,04+0,04+0)/4';
  begin
    perform public.resolve_season_questions(s, win);
    raise exception 'đóng lần hai phải bị từ chối' using errcode = 'P0001';
  exception when no_data_found then null;
  end;
  begin
    update public.question_outcomes set happened = not happened where question_id in (select id from public.questions where season_id = s);
    raise exception 'kết quả đã ghi không được đổi' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    update public.questions set status = 'open', resolved_at = null where season_id = s;
    raise exception 'câu hỏi đã đóng không được mở lại' using errcode = 'P0001';
  exception when check_violation then null;
  end;
end $$;
set local role anon;
do $$ begin
  assert (select count(*) from public.question_scores where kind = 'title' and brier = 0.035) >= 1, 'người đọc xem được điểm';
  begin
    perform public.resolve_season_questions(1, '{}');
    raise exception 'người đọc không được đóng câu hỏi' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
