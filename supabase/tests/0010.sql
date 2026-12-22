-- Chấm điểm dự đoán. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; shadow bigint;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'cham-a', 'cham-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'cham-b', 'cham-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, status, slug_vi, slug_en)
    values (season, a, b, now() + interval '1 day', 'scheduled', 'cham-a-b', 'cham-a-b') returning id into m;
  insert into public.model_versions (engine, version, status, backtest) values ('match', 'cham-bong', 'shadow', '{}') returning id into shadow;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.6, 0.25, 0.15);
  insert into public.predictions (match_id, source, model_version_id, p_home, p_draw, p_away) values (m, 'model', shadow, 0.2, 0.3, 0.5);
  assert public.score_predictions() = 0, 'trận chưa đá thì chưa chấm';
  update public.matches set status = 'finished', home_score = 2, away_score = 1 where id = m;
  assert public.score_predictions() = 2, 'chấm cả hai dự đoán';
  assert public.score_predictions() = 0, 'gọi lại không chấm trùng';
  assert (select brier = 0.245 and hit and outcome = 'home' from public.prediction_scores s join public.predictions p on p.id = s.prediction_id where p.source = 'mystic'), 'điểm Brier và trúng';
  assert (select brier = 0.98 and not hit from public.prediction_scores s join public.predictions p on p.id = s.prediction_id where p.source = 'model'), 'dự đoán sai';
  begin
    update public.prediction_scores set brier = 0;
    raise exception 'điểm chấm phải là chỉ-thêm' using errcode = 'P0001';
  exception when insufficient_privilege or raise_exception then
    if sqlerrm = 'điểm chấm phải là chỉ-thêm' then raise; end if;
  end;
end $$;
set local role anon;
do $$
begin
  assert (select count(*) from public.prediction_scores s join public.predictions p on p.id = s.prediction_id join public.matches m on m.id = p.match_id where m.slug_en = 'cham-a-b') = 1, 'người ngoài không thấy điểm của mô hình chưa công khai';
  assert (select scored >= 1 from public.prediction_score_totals where source = 'mystic'), 'bảng cộng dồn đọc được';
  assert not exists (select 1 from public.prediction_score_totals t where t.source = 'model' and t.brier = 0.98), 'bảng cộng dồn không lộ mô hình chưa công khai';
  begin
    perform public.score_predictions();
    raise exception 'anon không được chấm';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
