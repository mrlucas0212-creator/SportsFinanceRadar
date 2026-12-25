-- Hai sổ nội bộ cho chất lượng dữ liệu trận. Web không đọc; tình trạng hiện tại vẫn công bố ở /status.json.
-- 1. match_revisions: mỗi lần một trận ĐÃ CÓ KẾT QUẢ bị nguồn sửa (tỉ số, trạng thái), hoặc một trận đã có dự đoán khoá bị dời giờ.
--    Ghi bằng trigger nên không đường ghi nào lọt.
-- 2. data_issues: sổ vấn đề do worker kiểm sau mỗi lượt nạp. Mỗi vấn đề một dòng, có lúc thấy đầu, lúc thấy cuối, lúc hết;
--    cùng một vấn đề không sinh dòng mới mỗi ba giờ.
begin;

create table public.match_revisions (
  id bigint generated always as identity primary key,
  match_id bigint not null references public.matches (id) on delete cascade,
  kind text not null check (kind in ('result', 'kickoff')),
  old_status text not null, new_status text not null,
  old_home_score int, old_away_score int, new_home_score int, new_away_score int,
  old_kickoff_at timestamptz not null, new_kickoff_at timestamptz not null,
  changed_at timestamptz not null default now()
);
create index match_revisions_match_idx on public.match_revisions (match_id, changed_at desc);
create index match_revisions_changed_idx on public.match_revisions (changed_at desc);
alter table public.match_revisions enable row level security;
revoke all on public.match_revisions from anon, authenticated, service_role;
grant select on public.match_revisions to service_role;

create function public.note_match_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if old.status = 'finished' and (new.status <> 'finished' or new.home_score is distinct from old.home_score or new.away_score is distinct from old.away_score) then
    k := 'result';
  elsif new.kickoff_at <> old.kickoff_at and exists (select 1 from public.predictions p where p.match_id = old.id) then
    k := 'kickoff';
  else
    return new;
  end if;
  insert into public.match_revisions (match_id, kind, old_status, new_status, old_home_score, old_away_score, new_home_score, new_away_score, old_kickoff_at, new_kickoff_at)
    values (old.id, k, old.status, new.status, old.home_score, old.away_score, new.home_score, new.away_score, old.kickoff_at, new.kickoff_at);
  return new;
end $$;
revoke execute on function public.note_match_revision() from public, anon, authenticated;
create trigger matches_note_revision after update of status, home_score, away_score, kickoff_at on public.matches
  for each row execute function public.note_match_revision();

create table public.data_issues (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons (id) on delete cascade,
  check_key text not null check (check_key ~ '^[a-z_]+$'),
  severity text not null check (severity in ('error', 'warn')),
  match_ids bigint[] not null default '{}',
  detail text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  -- Số lần vấn đề này mở lại sau khi đã hết: nguồn sửa đi sửa lại thì con số này lớn.
  reopened int not null default 0 check (reopened >= 0),
  unique (season_id, check_key, match_ids)
);
create index data_issues_open_idx on public.data_issues (season_id) where resolved_at is null;
alter table public.data_issues enable row level security;
revoke all on public.data_issues from anon, authenticated, service_role;
grant select on public.data_issues to service_role;

-- Đối chiếu kết quả kiểm của một mùa với sổ: mở dòng mới, gia hạn dòng đang mở, mở lại dòng cũ, đóng dòng không còn thấy.
-- p_findings: [{"check": "...", "severity": "error|warn", "match_ids": [1, 2], "detail": "..."}]
create function public.record_data_issues(p_season_id bigint, p_findings jsonb) returns jsonb
language plpgsql security definer set search_path = pg_temp as $$
declare opened int; closed int;
begin
  drop table if exists pg_temp.data_issues_seen;
  create temporary table data_issues_seen on commit drop as
    select distinct on (f->>'check', ids.list) f->>'check' as check_key, f->>'severity' as severity, ids.list as match_ids, f->>'detail' as detail
    from jsonb_array_elements(p_findings) f
    cross join lateral (select coalesce(array_agg(v::bigint order by v::bigint), '{}') as list from jsonb_array_elements_text(f->'match_ids') v) ids;
  select count(*) into opened from pg_temp.data_issues_seen s
    where not exists (select 1 from public.data_issues d where d.season_id = p_season_id and d.check_key = s.check_key and d.match_ids = s.match_ids and d.resolved_at is null);
  insert into public.data_issues (season_id, check_key, severity, match_ids, detail)
    select p_season_id, check_key, severity, match_ids, detail from pg_temp.data_issues_seen
  on conflict (season_id, check_key, match_ids) do update
    set last_seen_at = now(), severity = excluded.severity, detail = excluded.detail,
        reopened = public.data_issues.reopened + (public.data_issues.resolved_at is not null)::int,
        first_seen_at = case when public.data_issues.resolved_at is not null then now() else public.data_issues.first_seen_at end,
        resolved_at = null;
  update public.data_issues d set resolved_at = now()
    where d.season_id = p_season_id and d.resolved_at is null
      and not exists (select 1 from pg_temp.data_issues_seen s where s.check_key = d.check_key and s.match_ids = d.match_ids);
  get diagnostics closed = row_count;
  return jsonb_build_object('opened', opened, 'closed', closed);
end $$;
revoke execute on function public.record_data_issues(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.record_data_issues(bigint, jsonb) to service_role;

commit;
