-- Năm câu hỏi đấu loại, số đội mỗi chặng, và việc chốt kiểm đúng số đội. Không ghi gì.
begin;
do $$
declare
  s record; v_ids bigint[]; v_model bigint; v_n int;
begin
  select se.id, se.rules into s from public.seasons se join public.competitions c on c.id = se.competition_id where c.slug_en = 'champions-league';
  assert s.rules #> '{knockout,stages}' = '{"last16": 16, "quarter": 8, "semi": 4, "final": 2, "title": 1}'::jsonb, 'số đội mỗi chặng';
  assert jsonb_array_length(s.rules -> 'slots') = 2 and jsonb_array_length(s.rules -> 'tiebreakers') = 9, 'phần còn lại của điều lệ giữ nguyên';
  assert (select count(*) from public.questions where season_id = s.id) = 7, 'bảy câu hỏi';
  assert not has_function_privilege('anon', 'public.resolve_season_questions(bigint,jsonb)', 'execute'), 'khách không chốt được';
  assert has_function_privilege('service_role', 'public.resolve_season_questions(bigint,jsonb)', 'execute'), 'worker chốt được';

  -- Dữ liệu giả trong giao dịch này: hai đội, một trận đã xong.
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select c.sport_id, 'doi-thu-52-' || k, 'test-team-52-' || k, 'Đội thử ' || k, 'Test team ' || k from generate_series(1, 2) k, public.competitions c where c.slug_en = 'champions-league';
  select array_agg(id order by id) into v_ids from public.teams where slug_vi like 'doi-thu-52-%';
  delete from public.matches where season_id = s.id;
  insert into public.matches (season_id, round, kickoff_at, status, home_team_id, away_team_id, home_score, away_score, slug_vi, slug_en)
    values (s.id, 'final', now() - interval '3 days', 'finished', v_ids[1], v_ids[2], 2, 1, 'tran-thu-52', 'test-match-52');
  insert into public.question_outcomes (question_id, team_id) select q.id, t from public.questions q, unnest(v_ids) t where q.season_id = s.id and q.kind in ('title', 'final');
  begin
    perform public.resolve_season_questions(s.id, jsonb_build_object('title', to_jsonb(v_ids)));
    raise exception 'phải từ chối hai nhà vô địch' using errcode = 'assert_failure';
  exception when check_violation then null; end;
  assert public.resolve_season_questions(s.id, jsonb_build_object('title', to_jsonb(v_ids[1:1]), 'final', to_jsonb(v_ids))) = 2, 'chốt được hai câu';
  assert (select count(*) from public.question_outcomes o join public.questions q on q.id = o.question_id where q.season_id = s.id and q.kind = 'title' and o.happened) = 1, 'một nhà vô địch';
end $$;
rollback;
