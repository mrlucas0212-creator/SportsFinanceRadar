-- Sổ sai số: đếm kết quả dưới 15% đã xảy ra. Số liệu giả, hoàn tác sau khi thử.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; v bigint; d record; c0 int; h0 int;
begin
  select coalesce(sum(calls), 0), coalesce(sum(happened), 0) into c0, h0 from public.prediction_surprises where source = 'model';
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-a', 'doi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-b', 'doi-b', 'B', 'B') returning id into b;
  select id into v from public.model_versions where engine = 'match' and status = 'primary';
  if v is null then
    insert into public.model_versions (engine, version, status, backtest) values ('match', 'thu-0068', 'primary', '{}') returning id into v;
  end if;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en) values (season, a, b, now() + interval '30 hours', true, 'doi-1', 'doi-1') returning id into m;
  insert into public.predictions (match_id, source, model_version_id, p_home, p_draw, p_away) values (m, 'model', v, 0.7, 0.2, 0.1);
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.2, 0.3, 0.5);
  update public.matches set status = 'finished', home_score = 0, away_score = 1 where id = m;
  perform public.score_predictions();

  -- Radar AI nói đội khách thắng 10%, và đội khách thắng: một lần nói, một lần xảy ra, kỳ vọng 0,1, phương sai 0,09.
  select * into d from public.prediction_surprises where source = 'model';
  assert d.calls = c0 + 1 and d.happened = h0 + 1, 'đếm sai kết quả dưới 15%';
  if c0 = 0 then assert d.expected = 0.1 and d.variance = 0.09 and d.matches = 1, 'kỳ vọng hay phương sai sai'; end if;
  -- Bài đọc ngày không có xác suất nào dưới 15% ở trận này.
  assert not has_table_privilege('anon', 'public.prediction_surprises', 'select'), 'người đọc ẩn danh không được đọc sổ sai số';
end $$;
rollback;
