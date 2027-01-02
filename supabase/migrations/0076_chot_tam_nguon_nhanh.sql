-- Chốt tạm theo nguồn nhanh khi nguồn chính im quá sáu giờ sau trận; nguồn chính về thì đối chiếu, khác thì theo nguồn chính (anh Lucas duyệt 02/01/2027).
-- Đêm 01/01/2027 football-data.org báo 12 trận Championship đã xong chậm tới hơn bảy giờ.
begin;
create table public.fast_results (
  match_id bigint primary key references public.matches (id) on delete cascade,
  home_score smallint not null check (home_score >= 0),
  away_score smallint not null check (away_score >= 0),
  settled_at timestamptz not null default now(),
  -- Điều nguồn chính nói sau đó; trống là còn chờ.
  official_status text check (official_status in ('finished', 'postponed', 'cancelled')),
  official_home smallint,
  official_away smallint,
  official_at timestamptz,
  check ((official_status is null) = (official_at is null)),
  check (official_status is distinct from 'finished' or (official_home is not null and official_away is not null))
);
comment on table public.fast_results is 'Kết quả chốt tạm theo nguồn nhanh và lần đối chiếu với nguồn chính. Mỗi trận một dòng, không xoá.';
alter table public.fast_results enable row level security;
revoke all on public.fast_results from anon, authenticated, service_role;
grant select on public.fast_results to anon, authenticated, service_role;
create policy fast_results_read on public.fast_results for select to anon, authenticated using (true);

create function public.fast_wait() returns interval language sql immutable set search_path = '' as $$ select interval '6 hours' $$;

-- Gọi sau mỗi lượt nạp, trước khi mô hình đọc kết quả và trước khi chấm. Trả các trận vừa chốt tạm, khớp, lệch, và còn giữ lại vì chưa đủ chắc.
create function public.settle_fast() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; settled jsonb := '[]'; matched jsonb := '[]'; differed jsonb := '[]'; held jsonb := '[]';
begin
  -- Đối chiếu trước. Việc nạp đã ghi kết quả của nguồn chính vào `matches`; ở đây chỉ ghi sổ.
  for r in
    select f.match_id, f.home_score, f.away_score, o.status, o.home_score as home, o.away_score as away
    from public.fast_results f
    join lateral (select x.* from public.match_reports x join public.matches m on m.id = x.match_id join public.seasons s on s.id = m.season_id
      left join public.source_priorities p on p.source_key = x.source_key and p.competition_id = s.competition_id
      where x.match_id = f.match_id order by p.priority nulls last, x.source_key limit 1) o on o.status in ('finished', 'postponed', 'cancelled')
    where f.official_at is null order by f.match_id
  loop
    update public.fast_results set official_status = r.status, official_home = r.home, official_away = r.away, official_at = now() where match_id = r.match_id;
    if r.status = 'finished' and r.home = r.home_score and r.away = r.away_score then matched := matched || to_jsonb(r.match_id);
    else differed := differed || jsonb_build_object('id', r.match_id, 'fast', r.home_score || '-' || r.away_score, 'official', case when r.status = 'finished' then r.home || '-' || r.away else r.status end); end if;
  end loop;
  -- Chốt tạm: nguồn nhanh báo hết trận đã giữ được đủ lâu, tỉ số đang hiện đúng là tỉ số nó nói, và số bàn trong danh sách sự kiện cũng khớp.
  for r in
    select m.id, m.home_score as home, m.away_score as away,
      coalesce(f.home_score = m.home_score and f.away_score = m.away_score
        and g.home = m.home_score and g.away = m.away_score, false) as sure
    from public.matches m
    join public.match_details d on d.match_id = m.id and d.ended_at <= now() - public.fast_wait()
    left join public.live_fast f on f.match_id = m.id
    cross join lateral (select count(*) filter (where e ->> 's' = 'home') as home, count(*) filter (where e ->> 's' = 'away') as away
      from jsonb_array_elements(case when jsonb_typeof(d.events) = 'array' then d.events else '[]' end) e where e ->> 't' in ('goal', 'own', 'penalty')) g
    where m.status in ('live', 'halftime') and m.kickoff_at > now() - interval '7 days' and m.kickoff_at < d.ended_at
      and not exists (select 1 from public.fast_results x where x.match_id = m.id)
    order by m.id for update of m
  loop
    if not r.sure then held := held || to_jsonb(r.id); continue; end if;
    insert into public.fast_results (match_id, home_score, away_score) values (r.id, r.home, r.away);
    -- Nguồn nhanh chỉ báo "hết trận" khi xong hai hiệp chính, nên đây cũng là tỉ số 90 phút.
    update public.matches set status = 'finished', minute = null, extra = extra || jsonb_build_object('score_90', jsonb_build_object('home', r.home, 'away', r.away)) where id = r.id;
    settled := settled || to_jsonb(r.id);
  end loop;
  return jsonb_build_object('settled', settled, 'matched', matched, 'differed', differed, 'held', held);
end $$;
revoke execute on function public.fast_wait(), public.settle_fast() from public, anon, authenticated;
grant execute on function public.settle_fast() to service_role;
commit;
