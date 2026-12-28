-- Chấm lại khi nguồn sửa tỉ số. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; m bigint; p bigint; before numeric;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-a', 'doi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-b', 'doi-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, now() + interval '30 hours', 'doi-1', 'doi-1') returning id into m;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.6, 0.25, 0.15) returning id into p;
  select coalesce(sum(brier), 0) into before from public.prediction_scores_current;

  update public.matches set status = 'finished', home_score = 1, away_score = 0 where id = m;
  assert public.score_predictions() = 1 and public.score_predictions() = 0, 'chấm đúng một lần';
  assert (select brier = 0.245 and hit and revision = 1 from public.prediction_scores_current where prediction_id = p), 'bản chấm đầu sai';

  -- Nguồn sửa thành hoà: thêm bản chấm thứ hai, bản đầu còn nguyên, bảng điểm tính theo bản mới.
  update public.matches set home_score = 1, away_score = 1 where id = m;
  assert public.score_predictions() = 1 and public.score_predictions() = 0, 'sửa tỉ số thì chấm lại đúng một lần';
  assert (select count(*) = 2 from public.prediction_scores where prediction_id = p), 'bản chấm cũ bị mất';
  assert (select outcome = 'draw' and brier = 0.945 and not hit and revision = 2 from public.prediction_scores_current where prediction_id = p), 'bản chấm lại sai';
  assert (select sum(brier) from public.prediction_scores_current) = before + 0.945, 'bảng điểm đếm cả bản cũ';
  assert (select count(*) from public.prediction_scores_current where prediction_id = p) = 1, 'một dự đoán hai bản hiệu lực';
  begin
    update public.prediction_scores set brier = 0 where prediction_id = p;
    raise exception 'sửa được bản chấm' using errcode = 'P0001';
  exception when others then if sqlstate = 'P0001' and sqlerrm = 'sửa được bản chấm' then raise; end if;
  end;
end $$;
rollback;
