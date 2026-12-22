-- Cho phép ghi một lần mô phỏng mùa "tính lại sau" với mốc thời gian trong quá khứ, để biểu đồ có lịch sử từ đầu mùa.
-- Điểm tính lại nhận ra được vì `created_at` muộn hơn `as_of`; không bao giờ ghi mốc ở tương lai.
begin;
drop function public.record_season_forecast(bigint, bigint, bigint, int, text, jsonb);
create function public.record_season_forecast(p_season_id bigint, p_model_version_id bigint, p_seed bigint, p_iterations int, p_inputs_hash text, p_rows jsonb, p_as_of timestamptz default null)
returns bigint language plpgsql set search_path = '' as $$
declare
  v_run bigint;
  v_now timestamptz := clock_timestamp();
  v_as_of timestamptz := coalesce(p_as_of, v_now);
  v_kind text;
begin
  if v_as_of > v_now then raise exception 'Mốc thời gian của lần mô phỏng không được ở tương lai' using errcode = 'check_violation'; end if;
  select x.kind into v_kind from jsonb_to_recordset(p_rows) as x (kind text)
    where not exists (select 1 from public.questions q where q.season_id = p_season_id and q.kind = x.kind) limit 1;
  if v_kind is not null then raise exception 'Mùa % chưa có câu hỏi loại %', p_season_id, v_kind using errcode = 'no_data_found'; end if;
  insert into public.simulation_runs (season_id, model_version_id, seed, iterations, inputs_hash, as_of)
    values (p_season_id, p_model_version_id, p_seed, p_iterations, p_inputs_hash, v_as_of) returning id into v_run;
  insert into public.question_outcomes (question_id, team_id)
    select q.id, x.team_id from jsonb_to_recordset(p_rows) as x (kind text, team_id bigint)
    join public.questions q on q.season_id = p_season_id and q.kind = x.kind
    on conflict do nothing;
  insert into public.probability_history (outcome_id, model_version_id, simulation_run_id, as_of, probability, cause)
    select o.id, p_model_version_id, v_run, v_as_of, x.probability, x.cause
    from jsonb_to_recordset(p_rows) as x (kind text, team_id bigint, probability numeric, cause jsonb)
    join public.questions q on q.season_id = p_season_id and q.kind = x.kind
    join public.question_outcomes o on o.question_id = q.id and o.team_id = x.team_id;
  return v_run;
end $$;
revoke execute on function public.record_season_forecast(bigint, bigint, bigint, int, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.record_season_forecast(bigint, bigint, bigint, int, text, jsonb, timestamptz) to service_role;
commit;
