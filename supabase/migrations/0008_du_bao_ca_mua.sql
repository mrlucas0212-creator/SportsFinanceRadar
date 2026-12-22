-- Dự báo cả mùa Ngoại hạng Anh: luật xếp hạng có nguồn, ba câu hỏi (vô địch, top 4, xuống hạng) và hàm ghi một lần mô phỏng.
begin;

-- Điều lệ đọc ngày 22/12/2026. Tiêu chí thứ năm (bàn sân khách trong các trận đối đầu) chưa có trong engine;
-- đội vẫn bằng nhau sau bốn tiêu chí thì mô phỏng bốc thăm.
update public.seasons s set
  rules = '{"schema_version": 1, "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "goal_diff", "goals_for", "head_to_head_points"], "deductions": [],
    "slots": [{"label_key": "title", "from_rank": 1, "to_rank": 1}, {"label_key": "top4", "from_rank": 1, "to_rank": 4},
      {"label_key": "relegation", "from_rank": 18, "to_rank": 20}]}',
  rules_source_url = 'https://www.premierleague.com/en/premier-league-explained', rules_verified_at = '2026-12-22'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'premier-league' and s.label = '2026/27';

insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select v.kind, s.id, v.slug_vi, v.slug_en, v.title_vi, v.title_en
  from public.seasons s join public.competitions c on c.id = s.competition_id,
    (values ('title', 'ngoai-hang-anh-2026-27-vo-dich', 'premier-league-2026-27-title', 'Đội nào vô địch Ngoại hạng Anh 2026/27?', 'Who wins the 2026/27 Premier League?'),
      ('top4', 'ngoai-hang-anh-2026-27-top-4', 'premier-league-2026-27-top-4', 'Đội nào vào top 4 Ngoại hạng Anh 2026/27?', 'Who finishes in the 2026/27 Premier League top four?'),
      ('relegation', 'ngoai-hang-anh-2026-27-xuong-hang', 'premier-league-2026-27-relegation', 'Đội nào xuống hạng ở Ngoại hạng Anh 2026/27?', 'Who is relegated from the 2026/27 Premier League?')
    ) v (kind, slug_vi, slug_en, title_vi, title_en)
  where c.slug_en = 'premier-league' and s.label = '2026/27' on conflict do nothing;

-- Ghi một lần mô phỏng cùng mọi xác suất của nó. `p_rows`: [{kind, team_id, probability, cause}].
create function public.record_season_forecast(p_season_id bigint, p_model_version_id bigint, p_seed bigint, p_iterations int, p_inputs_hash text, p_rows jsonb)
returns bigint language plpgsql set search_path = '' as $$
declare
  v_run bigint;
  v_now timestamptz := clock_timestamp();
  v_kind text;
begin
  select x.kind into v_kind from jsonb_to_recordset(p_rows) as x (kind text)
    where not exists (select 1 from public.questions q where q.season_id = p_season_id and q.kind = x.kind) limit 1;
  if v_kind is not null then raise exception 'Mùa % chưa có câu hỏi loại %', p_season_id, v_kind using errcode = 'no_data_found'; end if;
  insert into public.simulation_runs (season_id, model_version_id, seed, iterations, inputs_hash, as_of)
    values (p_season_id, p_model_version_id, p_seed, p_iterations, p_inputs_hash, v_now) returning id into v_run;
  insert into public.question_outcomes (question_id, team_id)
    select q.id, x.team_id from jsonb_to_recordset(p_rows) as x (kind text, team_id bigint)
    join public.questions q on q.season_id = p_season_id and q.kind = x.kind
    on conflict do nothing;
  insert into public.probability_history (outcome_id, model_version_id, simulation_run_id, as_of, probability, cause)
    select o.id, p_model_version_id, v_run, v_now, x.probability, x.cause
    from jsonb_to_recordset(p_rows) as x (kind text, team_id bigint, probability numeric, cause jsonb)
    join public.questions q on q.season_id = p_season_id and q.kind = x.kind
    join public.question_outcomes o on o.question_id = q.id and o.team_id = x.team_id;
  return v_run;
end $$;
revoke execute on function public.record_season_forecast(bigint, bigint, bigint, int, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_season_forecast(bigint, bigint, bigint, int, text, jsonb) to service_role;

commit;
