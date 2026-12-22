-- Độ quan trọng của trận: từ một lần mô phỏng mùa, xác suất từng suất (vô địch, top 4, xuống hạng) của hai đội
-- tách theo kết quả của một trận sắp đá. Chỉ-thêm như mọi bảng của engine.
begin;

create table public.match_stakes (
  simulation_run_id bigint not null references public.simulation_runs (id),
  model_version_id bigint not null references public.model_versions (id),
  match_id bigint not null references public.matches (id),
  team_id bigint not null references public.teams (id),
  kind text not null,
  -- Xác suất đội này đạt suất `kind` trong những lần mô phỏng mà trận kết thúc chủ nhà thắng, hoà, khách thắng.
  -- Rỗng khi kết quả đó không xảy ra lần nào.
  p_if_home numeric(7, 6) check (p_if_home between 0 and 1),
  p_if_draw numeric(7, 6) check (p_if_draw between 0 and 1),
  p_if_away numeric(7, 6) check (p_if_away between 0 and 1),
  n_home int not null check (n_home >= 0),
  n_draw int not null check (n_draw >= 0),
  n_away int not null check (n_away >= 0),
  primary key (simulation_run_id, match_id, team_id, kind),
  check ((p_if_home is null) = (n_home = 0) and (p_if_draw is null) = (n_draw = 0) and (p_if_away is null) = (n_away = 0))
);
create index match_stakes_match on public.match_stakes (match_id, simulation_run_id desc);
alter table public.match_stakes enable row level security;
create policy match_stakes_read on public.match_stakes for select to anon, authenticated using (public.is_public_model(model_version_id));
revoke all on public.match_stakes from anon, authenticated;
grant select on public.match_stakes to anon, authenticated;
grant select, insert on public.match_stakes to service_role;
revoke update, delete on public.match_stakes from service_role;
create trigger match_stakes_append_only before update or delete or truncate on public.match_stakes
  for each statement execute function public.forbid_change();

-- Ghi độ quan trọng cho lần mô phỏng mới nhất của mùa có đúng mã băm đầu vào này.
-- `p_rows`: [{match_id, team_id, kind, p_if_home, p_if_draw, p_if_away, n_home, n_draw, n_away}]. Trả số dòng đã ghi; gọi lại không ghi trùng.
create function public.record_match_stakes(p_season_id bigint, p_model_version_id bigint, p_inputs_hash text, p_rows jsonb)
returns int language plpgsql set search_path = '' as $$
declare
  v_run bigint;
  n int;
begin
  select r.id into v_run from public.simulation_runs r
    where r.season_id = p_season_id and r.model_version_id = p_model_version_id and r.inputs_hash = p_inputs_hash
    order by r.as_of desc limit 1;
  if v_run is null then raise exception 'Chưa có lần mô phỏng nào với mã băm này' using errcode = 'no_data_found'; end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as x (match_id bigint, team_id bigint)
      left join public.matches m on m.id = x.match_id and m.season_id = p_season_id and x.team_id in (m.home_team_id, m.away_team_id)
      where m.id is null) then
    raise exception 'Có dòng không thuộc trận của mùa này hoặc không phải đội trong trận' using errcode = 'check_violation';
  end if;
  insert into public.match_stakes (simulation_run_id, model_version_id, match_id, team_id, kind, p_if_home, p_if_draw, p_if_away, n_home, n_draw, n_away)
    select v_run, p_model_version_id, x.match_id, x.team_id, x.kind, x.p_if_home, x.p_if_draw, x.p_if_away, x.n_home, x.n_draw, x.n_away
    from jsonb_to_recordset(p_rows) as x (match_id bigint, team_id bigint, kind text, p_if_home numeric, p_if_draw numeric, p_if_away numeric, n_home int, n_draw int, n_away int)
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.record_match_stakes(bigint, bigint, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_match_stakes(bigint, bigint, text, jsonb) to service_role;

commit;
