-- 0032: Lucas Index tính chung một bảng cho các giải quốc nội và cúp liên giải (xem `rateTogether`), mỗi ngày một lần chụp.
-- Khác bảng `ratings` (Index trong từng giải): ở đây mọi câu lạc bộ nằm trên cùng một thang nên so được giữa các giải.
begin;

create table public.shared_ratings (
  model_version_id bigint not null references public.model_versions (id),
  as_of date not null,
  team_id bigint not null references public.teams (id),
  rating numeric not null,
  rating_sd numeric not null check (rating_sd > 0),
  rank int not null check (rank > 0),
  created_at timestamptz not null default now(),
  primary key (model_version_id, as_of, team_id)
);
alter table public.shared_ratings enable row level security;
create policy shared_ratings_read on public.shared_ratings for select to anon, authenticated using (public.is_public_model(model_version_id));
revoke all on public.shared_ratings from anon, authenticated, service_role;
grant select on public.shared_ratings to anon, authenticated;
grant select, insert on public.shared_ratings to service_role;
create trigger shared_ratings_append_only before update or delete or truncate on public.shared_ratings
  for each statement execute function public.forbid_change();

commit;
