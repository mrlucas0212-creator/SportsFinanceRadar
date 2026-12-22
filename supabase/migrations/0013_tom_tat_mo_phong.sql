-- 0013: giữ lại hai thứ lần mô phỏng mùa đã tính ra nhưng trước đây bỏ đi: phân bố thứ hạng của từng đội và số điểm ở từng thứ hạng.
-- Từ đó trang trả lời được "bao nhiêu điểm thì vô địch, vào top 4, trụ hạng" và "đội này có thể về đích ở đâu".
begin;

create table public.simulation_summaries (
  simulation_run_id bigint primary key references public.simulation_runs (id),
  model_version_id bigint not null references public.model_versions (id),
  -- [{team_id, ranks: [xác suất về nhất, về nhì, ...]}]
  team_ranks jsonb not null check (jsonb_typeof(team_ranks) = 'array' and jsonb_array_length(team_ranks) > 0),
  -- [{rank, mean, p10, p50, p90}]: số điểm của đội đứng ở thứ hạng đó khi mùa kết thúc
  rank_points jsonb not null check (jsonb_typeof(rank_points) = 'array' and jsonb_array_length(rank_points) > 0),
  created_at timestamptz not null default now()
);
alter table public.simulation_summaries enable row level security;
create policy simulation_summaries_read on public.simulation_summaries for select to anon, authenticated using (public.is_public_model(model_version_id));
revoke all on public.simulation_summaries from anon, authenticated, service_role;
grant select on public.simulation_summaries to anon, authenticated;
grant select, insert on public.simulation_summaries to service_role;
create trigger simulation_summaries_append_only before update or delete or truncate on public.simulation_summaries
  for each statement execute function public.forbid_change();

-- Ghi tóm tắt cho lần mô phỏng mới nhất của mùa có đúng mã băm đầu vào này. Trả true nếu vừa ghi; gọi lại không ghi trùng.
create function public.record_simulation_summary(p_season_id bigint, p_model_version_id bigint, p_inputs_hash text, p_team_ranks jsonb, p_rank_points jsonb)
returns boolean language plpgsql set search_path = '' as $$
declare
  v_run bigint;
  n int;
begin
  select r.id into v_run from public.simulation_runs r
    where r.season_id = p_season_id and r.model_version_id = p_model_version_id and r.inputs_hash = p_inputs_hash
    order by r.as_of desc limit 1;
  if v_run is null then raise exception 'Chưa có lần mô phỏng nào với mã băm này' using errcode = 'no_data_found'; end if;
  if exists (select 1 from jsonb_to_recordset(p_team_ranks) as x (team_id bigint)
      where not exists (select 1 from public.matches m where m.season_id = p_season_id and x.team_id in (m.home_team_id, m.away_team_id))) then
    raise exception 'Có đội không thuộc mùa này' using errcode = 'check_violation';
  end if;
  insert into public.simulation_summaries (simulation_run_id, model_version_id, team_ranks, rank_points)
    values (v_run, p_model_version_id, p_team_ranks, p_rank_points) on conflict do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function public.record_simulation_summary(bigint, bigint, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.record_simulation_summary(bigint, bigint, text, jsonb, jsonb) to service_role;

commit;
