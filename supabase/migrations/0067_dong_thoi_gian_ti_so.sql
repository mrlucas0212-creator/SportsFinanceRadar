-- Dòng thời gian của trận: mỗi lần trạng thái hay tỉ số của trận đang đá đổi thì tự ghi một dòng, kèm giờ ghi nhận.
-- Nguồn chỉ cho tỉ số và có độ trễ, nên `at` là lúc trang nhận được, không phải phút thi đấu. Không có người ghi bàn.
-- Ghi bằng trigger nên không đường ghi nào lọt; không vai trò nào được sửa hay xoá.
begin;

create table public.match_moments (
  id bigint generated always as identity primary key,
  match_id bigint not null references public.matches (id) on delete cascade,
  status text not null check (status in ('live', 'halftime', 'finished')),
  home_score smallint not null check (home_score >= 0),
  away_score smallint not null check (away_score >= 0),
  at timestamptz not null default now()
);
create index match_moments_match_idx on public.match_moments (match_id, id);
create index match_moments_at_idx on public.match_moments (at desc);
alter table public.match_moments enable row level security;
revoke all on public.match_moments from anon, authenticated, service_role;
grant select on public.match_moments to anon, authenticated, service_role;
create policy match_moments_read on public.match_moments for select to anon, authenticated using (true);

create function public.note_match_moment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('live', 'halftime', 'finished') and new.home_score is not null and new.away_score is not null
    and (new.status, new.home_score, new.away_score) is distinct from (old.status, old.home_score, old.away_score) then
    insert into public.match_moments (match_id, status, home_score, away_score) values (new.id, new.status, new.home_score, new.away_score);
  end if;
  return new;
end $$;
revoke execute on function public.note_match_moment() from public, anon, authenticated;
create trigger matches_note_moment after update of status, home_score, away_score on public.matches
  for each row execute function public.note_match_moment();

commit;
