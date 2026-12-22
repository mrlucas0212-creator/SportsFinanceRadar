-- 0014: xác suất trước trận "tính lại sau" cho các trận đã đá, bằng mô hình hiện tại và chỉ kết quả có trước ngày đá.
-- Không phải dự đoán đã khoá: không có mã băm, không vào sổ cái, không được chấm vào bảng điểm chính thức.
-- Dùng để biết kết quả nào bất ngờ và đội nào được nhiều điểm hơn mức mô hình chờ đợi.
begin;

create table public.match_expectations (
  match_id bigint not null references public.matches (id),
  model_version_id bigint not null references public.model_versions (id),
  p_home numeric(7, 6) not null check (p_home between 0 and 1),
  p_draw numeric(7, 6) not null check (p_draw between 0 and 1),
  p_away numeric(7, 6) not null check (p_away between 0 and 1),
  home_rating numeric not null,
  away_rating numeric not null,
  created_at timestamptz not null default now(),
  primary key (match_id, model_version_id),
  check (abs(p_home + p_draw + p_away - 1) < 0.00001)
);
alter table public.match_expectations enable row level security;
create policy match_expectations_read on public.match_expectations for select to anon, authenticated using (public.is_public_model(model_version_id));
revoke all on public.match_expectations from anon, authenticated, service_role;
grant select on public.match_expectations to anon, authenticated;
grant select, insert on public.match_expectations to service_role;
create trigger match_expectations_append_only before update or delete or truncate on public.match_expectations
  for each statement execute function public.forbid_change();

-- `p_rows`: [{match_id, p_home, p_draw, p_away, home_rating, away_rating}]. Chỉ nhận trận đã kết thúc. Trả số dòng vừa ghi; gọi lại không ghi trùng.
create function public.record_match_expectations(p_model_version_id bigint, p_rows jsonb)
returns int language plpgsql set search_path = '' as $$
declare
  n int;
begin
  if exists (select 1 from jsonb_to_recordset(p_rows) as x (match_id bigint)
      left join public.matches m on m.id = x.match_id and m.status = 'finished' where m.id is null) then
    raise exception 'Có dòng không thuộc trận đã kết thúc' using errcode = 'check_violation';
  end if;
  insert into public.match_expectations (match_id, model_version_id, p_home, p_draw, p_away, home_rating, away_rating)
    select x.match_id, p_model_version_id, x.p_home, x.p_draw, x.p_away, x.home_rating, x.away_rating
    from jsonb_to_recordset(p_rows) as x (match_id bigint, p_home numeric, p_draw numeric, p_away numeric, home_rating numeric, away_rating numeric)
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.record_match_expectations(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.record_match_expectations(bigint, jsonb) to service_role;

commit;
