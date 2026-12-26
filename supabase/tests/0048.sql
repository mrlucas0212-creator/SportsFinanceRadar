-- Khoá lại khi trận dời ngày. Đội, trận và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  season bigint := (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_en = 'premier-league');
  a bigint; b bigint; moved bigint; nudged bigint; early bigint; t timestamptz := now() + interval '30 hours';
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-a', 'doi-a', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'doi-b', 'doi-b', 'B', 'B') returning id into b;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, t, 'doi-1', 'doi-1') returning id into moved;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, b, a, t, 'doi-2', 'doi-2') returning id into nudged;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (moved, 'mystic', 0.6, 0.25, 0.15), (nudged, 'mystic', 0.5, 0.3, 0.2);

  begin
    insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (moved, 'mystic', 0.1, 0.1, 0.8);
    raise exception 'không được khoá hai lần cho cùng một giờ' using errcode = 'P0001';
  exception when unique_violation then null;
  end;

  -- Xê dịch vài giờ: bản cũ còn hiệu lực, không khoá thêm, vẫn được chấm.
  update public.matches set kickoff_at = t + interval '3 hours' where id = nudged;
  begin
    insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (nudged, 'mystic', 0.1, 0.1, 0.8);
    raise exception 'dời vài giờ thì không được khoá lại' using errcode = 'P0001';
  exception when unique_violation then null;
  end;

  -- Dời ba tuần: khoá lại được, chỉ bản mới được chấm, bản cũ còn nguyên.
  update public.matches set kickoff_at = t + interval '21 days' where id = moved;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (moved, 'mystic', 0.2, 0.3, 0.5);
  update public.matches set status = 'finished', home_score = 0, away_score = 1 where id in (moved, nudged);
  assert public.score_predictions() = 2, 'mỗi trận đúng một dự đoán được chấm';
  assert (select count(*) = 2 from public.predictions where match_id = moved), 'bản cũ không bị xoá';
  assert (select p.p_away = 0.5 from public.prediction_scores s join public.predictions p on p.id = s.prediction_id where p.match_id = moved), 'chấm bản khoá sau';
  assert public.score_predictions() = 0, 'gọi lại không chấm bản hết hiệu lực';

  -- Nguồn sửa giờ về trước lúc khoá: dự đoán không còn chứng minh được là có trước trận, nên không chấm.
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, a, b, now() + interval '2 hours', 'doi-3', 'doi-3') returning id into early;
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (early, 'mystic', 0.6, 0.25, 0.15);
  update public.matches set kickoff_at = now() - interval '1 hour', status = 'finished', home_score = 1, away_score = 0 where id = early;
  assert public.score_predictions() = 0, 'khoá sau giờ bóng lăn thật thì không chấm';
end $$;
rollback;
