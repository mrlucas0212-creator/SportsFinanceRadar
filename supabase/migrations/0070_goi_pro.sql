-- Gói Pro của Highlightly (28/12/2026): nâng hạn và nhịp hỏi chi tiết trận bóng đá. Chỉ đổi con số trong `detail_plan` (0069), không đổi cách chọn việc.
begin;
create or replace function public.detail_plan(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cap constant integer := 3500;    -- gói Pro 7.500 lượt mỗi ngày dùng chung cho mọi môn; phần còn lại dành cho các môn khác và việc kiểm tay
  most constant integer := 200;    -- số trận mỗi ngày được giữ phần, theo thứ tự ưu tiên của giải
  today date := (p_now at time zone 'utc')::date;
  used integer; held integer; j record;
begin
  perform pg_advisory_xact_lock(hashtext('detail_plan'));
  select count(*) into used from public.detail_calls where (at at time zone 'utc')::date = today;
  if used >= cap then return null; end if;

  create temp table if not exists pg_temp.detail_pick (id bigint, kickoff_at timestamptz, status text, rank int, league_key text, day date, k text, has_lineups boolean, ended timestamptz, last_detail timestamptz, tries_after int) on commit drop;
  truncate pg_temp.detail_pick;
  insert into pg_temp.detail_pick
    select r.id, r.kickoff_at, r.status, r.rank, r.league_key, r.day,
      (select i.provider_key from public.provider_ids i where i.entity_type = 'match' and i.provider = 'highlightly' and i.entity_id = r.id limit 1),
      exists (select 1 from public.match_details d where d.match_id = r.id and d.lineups is not null), e.ended,
      (select max(c.at) from public.detail_calls c where c.match_id = r.id and c.kind = 'detail'),
      (select count(*) from public.detail_calls c where c.match_id = r.id and c.kind = 'detail' and c.at >= e.ended)
    from (
      select m.id, m.kickoff_at, m.status, l.rank, l.league_key, (m.kickoff_at at time zone 'utc')::date as day,
        row_number() over (partition by (m.kickoff_at at time zone 'utc')::date order by l.rank, m.kickoff_at, m.id) as n
      from public.matches m join public.seasons s on s.id = m.season_id join public.detail_leagues l on l.competition_id = s.competition_id
      where m.kickoff_confirmed and m.status not in ('postponed', 'cancelled') and m.kickoff_at >= date_trunc('day', p_now at time zone 'utc') at time zone 'utc' - interval '1 day'
        and m.kickoff_at < date_trunc('day', p_now at time zone 'utc') at time zone 'utc' + interval '1 day 2 hours'
    ) r
    -- Lúc trận xong: mốc kết thúc đầu tiên; trận không có mốc thì coi như hai tiếng rưỡi sau giờ bóng lăn.
    left join lateral (select case when r.status = 'finished' then coalesce((select min(x.at) from public.match_moments x where x.match_id = r.id and x.status = 'finished'), r.kickoff_at + interval '150 minutes') end as ended) e on true
    where r.n <= most and r.kickoff_at > p_now - interval '6 hours';

  -- Phần phải giữ cho các trận còn lại hôm nay: một lượt đội hình, một lượt sau trận, và một lượt tìm mã cho mỗi giải.
  select coalesce(sum((not has_lineups)::int + (ended is null or tries_after = 0)::int), 0) + count(distinct league_key) filter (where k is null) into held from pg_temp.detail_pick where day = today;

  select * into j from (
    -- 1. Tìm mã trận của cả giải trong ngày: một lượt cho mọi trận.
    select 1 as pri, 'find' as kind, null::bigint as match_id, null::text as k, p.league_key, p.day, min(p.rank) as rank, min(p.kickoff_at) as kickoff_at, true as must
      from pg_temp.detail_pick p where p.k is null and p.kickoff_at < p_now + interval '75 minutes'
        and (select count(*) from public.detail_calls c where c.kind = 'find' and c.league_key = p.league_key and c.day = p.day) < 3
        and not exists (select 1 from public.detail_calls c where c.kind = 'find' and c.league_key = p.league_key and c.day = p.day and c.at > p_now - interval '40 minutes')
      group by p.league_key, p.day
    union all
    -- 2. Trận vừa xong: sự kiện và thống kê đầy đủ. Lượt trước hỏng thì thử lại, tối đa ba lần.
    select 2, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, true from pg_temp.detail_pick p
      where p.k is not null and p.ended <= p_now and (p.tries_after = 0 or (p.tries_after < 3 and p.last_detail < p_now - interval '10 minutes'
        and not exists (select 1 from public.match_details d where d.match_id = p.id and d.events_at >= p.ended)))
    union all
    -- 3. Đội hình: có từ khoảng một giờ tới nửa giờ trước trận.
    select 3, 'lineups', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, true from pg_temp.detail_pick p
      where p.k is not null and not p.has_lineups and p.kickoff_at < p_now + interval '55 minutes'
        and (select count(*) from public.detail_calls c where c.match_id = p.id and c.kind = 'lineups') < 12
        and not exists (select 1 from public.detail_calls c where c.match_id = p.id and c.kind = 'lineups' and c.at > p_now - interval '9 minutes')
    union all
    -- 4. Vừa có bàn, hay vừa nghỉ giữa hiệp.
    select 4, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false from pg_temp.detail_pick p
      where p.k is not null and p.status in ('live', 'halftime') and exists (
        select 1 from (select x.at, x.status, x.home_score + x.away_score as goals, lag(x.home_score + x.away_score, 1, 0) over (order by x.id) as was from public.match_moments x where x.match_id = p.id) x
        where (x.goals <> x.was or x.status = 'halftime') and x.at > coalesce(p.last_detail, '-infinity'))
    union all
    -- 5. Xem lại sau trận một lần: nguồn hay chỉnh thống kê.
    select 5, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false from pg_temp.detail_pick p
      where p.k is not null and p.tries_after = 1 and p.ended < p_now - interval '40 minutes'
    union all
    -- 6. Còn dư lượt: hỏi khoảng hai phút một lần để thẻ và thay người lên gần lúc xảy ra.
    select 6, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false from pg_temp.detail_pick p
      where p.k is not null and p.status = 'live' and used + held < cap - 300 and coalesce(p.last_detail, p.kickoff_at) < p_now - interval '110 seconds'
  ) x where x.must or used + held < cap
  order by x.pri, x.rank, x.kickoff_at, x.match_id limit 1;
  if not found then return null; end if;

  insert into public.detail_calls (at, kind, match_id, league_key, day) values (p_now, j.kind, j.match_id, j.league_key, j.day);
  return jsonb_build_object('kind', j.kind, 'match_id', j.match_id, 'key', j.k, 'league', j.league_key, 'day', j.day, 'used', used + 1);
end $$;
commit;
