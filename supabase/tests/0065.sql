-- Độ khớp và so cặp trên dự đoán đã khoá. Số liệu giả, hoàn tác sau khi thử.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; v bigint; d record; n0 int; c0 int;
begin
  select coalesce(sum(calls), 0) into c0 from public.prediction_calibration where source = 'mystic';
  select matches into n0 from public.prediction_duel;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-a', 'doi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-b', 'doi-b', 'B', 'B') returning id into b;
  select id into v from public.model_versions where engine = 'match' and status = 'primary';
  if v is null then
    insert into public.model_versions (engine, version, status, backtest) values ('match', 'thu-0065', 'primary', '{}') returning id into v;
  end if;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en) values (season, a, b, now() + interval '30 hours', true, 'doi-1', 'doi-1') returning id into m;
  insert into public.predictions (match_id, source, model_version_id, p_home, p_draw, p_away) values (m, 'model', v, 0.7, 0.2, 0.1);
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.2, 0.3, 0.5);
  update public.matches set status = 'finished', home_score = 2, away_score = 0 where id = m;
  perform public.score_predictions();

  -- Bài đọc ngày: 0,2 (khoảng 1, đã xảy ra), 0,3 (khoảng 1), 0,5 (khoảng 2).
  assert (select sum(calls) from public.prediction_calibration where source = 'mystic') = c0 + 3, 'mỗi dự đoán phải cho ba xác suất';
  assert (select count(*) from public.prediction_calibration where source = 'mystic' and bin in (1, 2)) = 2, 'gom sai khoảng';
  assert (select max(bin) from public.prediction_calibration) <= 4, 'xác suất 100% phải rơi vào khoảng cuối';
  select * into d from public.prediction_duel;
  assert d.matches = coalesce(n0, 0) + 1, 'so cặp phải đếm đúng một trận mới';
  if coalesce(n0, 0) = 0 then
    -- Radar AI: 0,09 + 0,04 + 0,01 = 0,14. Bài đọc ngày: 0,64 + 0,09 + 0,25 = 0,98.
    assert d.brier_model = 0.14 and d.brier_mystic = 0.98 and d.model_better_by = 0.84 and d.standard_error is null, 'so cặp sai';
  end if;
end $$;
rollback;
