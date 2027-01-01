-- Bảng tỉ số theo giải: một lời gọi trả tỉ số, trạng thái và phút của mọi trận trong giải. Trước đây mỗi trận một lời gọi,
-- nên tối thứ Bảy có hơn mười trận cùng giờ thì mỗi trận phải chờ hai tới ba phút mới được hỏi lại.
-- Đo ngày 01/01/2027: bảng cả giải không chậm hơn chi tiết từng trận.
-- Khoá tỉ số không được thêm quyền: `board_save` chỉ đổi đúng những cột `detail_save` (0072) đã đổi, cho trận đang trong giờ của giải vừa được giao.
begin;
alter table public.detail_calls drop constraint detail_calls_kind_check, add constraint detail_calls_kind_check check (kind in ('find', 'lineups', 'detail', 'board'));
-- Lần cuối tỉ số của trận đến từ bảng cả giải.
alter table public.live_fast add column board_at timestamptz;
-- Lần đầu nghe tỉ số thấp hơn tỉ số đang giữ. Nguồn có lúc trả bản cũ vài giây, nên bàn bị huỷ phải nghe hai lần mới tin.
alter table public.live_fast add column drop_at timestamptz;
-- Lúc nghe được phút thi đấu. Khác `events_at` vì bảng cả giải có phút mà không có sự kiện.
alter table public.match_details add column clock_at timestamptz;
update public.match_details set clock_at = events_at where clock is not null;

-- Hạn cho bóng đá mỗi ngày UTC. Gói Pro 7.500 lượt dùng chung cho mọi môn; đo sáng 01/01/2027, cả tài khoản dùng khoảng 220 lượt trong gần năm giờ đầu ngày.
create function public.detail_cap() returns integer language sql immutable set search_path = '' as 'select 5500';

-- Nhịp hỏi tỉ số: nhanh nhất mà số lượt còn lại trong ngày chịu được. Tính theo giải, vì mỗi giải đang đá tốn một lời gọi mỗi nhịp.
create function public.detail_pace(p_now timestamptz) returns interval
language sql stable security definer set search_path = '' as $$
  with span as (select date_trunc('day', p_now at time zone 'utc') at time zone 'utc' as day),
  left_today as (
    select m.kickoff_at, l.league_key from span, public.matches m join public.seasons s on s.id = m.season_id join public.detail_leagues l on l.competition_id = s.competition_id
    where m.kickoff_confirmed and m.status in ('scheduled', 'live', 'halftime') and m.kickoff_at > p_now - interval '2 hours' and m.kickoff_at < span.day + interval '1 day'
  ),
  slots as (select g.t, x.league_key, count(*) as n from span, generate_series(p_now, span.day + interval '1 day', interval '5 minutes') g(t) join left_today x on g.t >= x.kickoff_at and g.t < x.kickoff_at + interval '2 hours' group by 1, 2),
  need as (select coalesce(5 * count(*), 0) as per_minute, coalesce(5 * sum(n) filter (where n > 1), 0) / 3 as extra from slots),
  -- Mỗi trận giữ bảy lượt: đội hình, hai lượt sau trận, và các lượt hỏi thêm khi có bàn.
  room as (select public.detail_cap() - 300 - (select count(*) from public.detail_calls c, span where c.at >= span.day and c.at < span.day + interval '1 day') - 7 * (select count(*) from left_today) - need.extra as n, need.per_minute from need)
  select case when room.n >= 2 * room.per_minute then interval '25 seconds' when room.n >= room.per_minute then interval '50 seconds' else interval '110 seconds' end from room
$$;

-- Các giải cần hỏi bảng tỉ số lúc này, đã trừ vào hạn ngày. Chỉ giải có từ hai trận đang đá; giải có một trận thì lượt hỏi chi tiết đã kèm tỉ số.
create function public.board_plan(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gap interval; jobs jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('detail_plan'));
  if (select count(*) from public.detail_calls c where (c.at at time zone 'utc')::date = (p_now at time zone 'utc')::date) >= public.detail_cap() - 300 then return '[]'; end if;
  gap := public.detail_pace(p_now);
  with busy as (
    select l.league_key, l.rank, (m.kickoff_at at time zone 'utc')::date as day
    from public.matches m join public.seasons s on s.id = m.season_id join public.detail_leagues l on l.competition_id = s.competition_id
    where m.kickoff_confirmed and m.kickoff_at <= p_now and (m.status in ('live', 'halftime') and m.kickoff_at > p_now - interval '6 hours' or m.status = 'scheduled' and m.kickoff_at > p_now - interval '3 hours')
      and exists (select 1 from public.provider_ids i where i.entity_type = 'match' and i.provider = 'highlightly' and i.entity_id = m.id)
    group by l.league_key, l.rank, 3
    having count(*) > 1
  ), pick as (
    select b.league_key, b.day from busy b
    where not exists (select 1 from public.detail_calls c where c.kind = 'board' and c.league_key = b.league_key and c.day = b.day and c.at > p_now - gap)
    order by b.rank limit 8
  ), noted as (insert into public.detail_calls (at, kind, league_key, day) select p_now, 'board', p.league_key, p.day from pick p returning league_key, day)
  select coalesce(jsonb_agg(jsonb_build_object('league', n.league_key, 'day', n.day)), '[]') into jobs from noted n;
  return jobs;
end $$;

create function public.board_next(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.live_key_ok(p_key) then raise exception 'Khoá không đúng' using errcode = '42501'; end if;
  return public.board_plan(now());
end $$;

-- Nơi duy nhất đổi tỉ số theo nguồn nhanh, dùng chung cho bảng cả giải và chi tiết một trận. Trả true khi trận có đổi.
create function public.fast_apply(p_id bigint, p_phase text, p_home integer, p_away integer, p_clock integer, p_board boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare f public.live_fast; known boolean; lower boolean;
begin
  if not exists (select 1 from public.matches m where m.id = p_id and m.status in ('scheduled', 'live', 'halftime') and m.kickoff_at between now() - interval '6 hours' and now() + interval '2 minutes') then return false; end if;
  select * into f from public.live_fast x where x.match_id = p_id for update;
  known := found;
  -- Trận đang theo bảng cả giải thì chi tiết không đổi tỉ số: hai câu trả lời lệch nhau vài giây sẽ thành bàn thắng rồi bàn bị huỷ giả.
  if known and not p_board and f.board_at > now() - interval '150 seconds' then return false; end if;
  -- Hiệp phụ, hoãn hay trạng thái lạ: trả quyền cho nguồn chính.
  if p_phase is null or p_phase not in ('live', 'halftime') or p_home is null or p_away is null or p_home not between 0 and 99 or p_away not between 0 and 99 then
    delete from public.live_fast where match_id = p_id;
    return false;
  end if;
  -- Phút lùi lại một chút trong cùng hiệp là bản cũ: bỏ cả câu trả lời. Nguồn sửa đồng hồ thật thì sau hai phút được nhận.
  if known and f.status = 'live' and p_phase = 'live' and exists (select 1 from public.match_details d where d.match_id = p_id and d.clock > p_clock and d.clock - p_clock <= 3 and d.clock_at > now() - interval '2 minutes') then return false; end if;
  lower := known and f.at > now() - interval '12 minutes' and (p_home < f.home_score or p_away < f.away_score);
  if lower and (f.drop_at is null or f.drop_at > now() - interval '15 seconds') then
    update public.live_fast set drop_at = coalesce(f.drop_at, now()), at = now(), board_at = case when p_board then now() else board_at end where match_id = p_id;
    return false;
  end if;
  insert into public.live_fast as x (match_id, status, home_score, away_score, at, board_at) values (p_id, p_phase, p_home, p_away, now(), case when p_board then now() end)
    on conflict (match_id) do update set status = excluded.status, home_score = excluded.home_score, away_score = excluded.away_score, at = excluded.at, board_at = coalesce(excluded.board_at, x.board_at), drop_at = null;
  if p_clock between 0 and 130 then update public.match_details set clock = p_clock, clock_at = now() where match_id = p_id; end if;
  update public.matches m set status = p_phase, home_score = p_home, away_score = p_away where m.id = p_id and (m.status, m.home_score, m.away_score) is distinct from (p_phase, p_home, p_away);
  return found;
end $$;

-- p = [{"key", "phase": "live"|"halftime"|null, "home", "away", "clock"}]. Chỉ nhận cho giải vừa được giao. Trả số trận có tỉ số hay trạng thái đổi.
create function public.board_save(p_key text, p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  if not public.live_key_ok(p_key) then raise exception 'Khoá không đúng' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 400 or length(p::text) > 60000 then raise exception 'Bảng tỉ số không hợp lệ' using errcode = '22023'; end if;
  for r in
    select i.entity_id as id, x.phase, x.home, x.away, x.clock
    from jsonb_to_recordset(p) as x(key text, phase text, home integer, away integer, clock integer)
    join public.provider_ids i on i.provider = 'highlightly' and i.entity_type = 'match' and i.provider_key = x.key
    join public.matches m on m.id = i.entity_id join public.seasons s on s.id = m.season_id join public.detail_leagues l on l.competition_id = s.competition_id
    where exists (select 1 from public.detail_calls c where c.kind = 'board' and c.league_key = l.league_key and c.at > now() - interval '5 minutes')
    order by i.entity_id
  loop
    if public.fast_apply(r.id, r.phase, r.home, r.away, r.clock, true) then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke execute on function public.detail_cap(), public.detail_pace(timestamptz), public.board_plan(timestamptz), public.fast_apply(bigint, text, integer, integer, integer, boolean), public.board_next(text), public.board_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.board_next(text), public.board_save(text, jsonb) to anon;

create or replace function public.detail_save(p_key text, p_kind text, p_match_id bigint, p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer := 0; mark integer := case when p ->> 'clock' ~ '^\d{1,3}$' then least((p ->> 'clock')::int, 130) end;
begin
  if not public.live_key_ok(p_key) then raise exception 'Khoá không đúng' using errcode = '42501'; end if;
  if p is null or length(p::text) > 60000 then raise exception 'Dữ liệu không hợp lệ' using errcode = '22023'; end if;
  if p_kind = 'find' then
    if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 100 then raise exception 'Danh sách trận không hợp lệ' using errcode = '22023'; end if;
    -- Đúng hai đội, đúng sân, lệch giờ không quá một ngày rưỡi: không ghép theo tên.
    insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
      select distinct on (m.id) 'match', m.id, 'highlightly', x.key
      from jsonb_to_recordset(p) as x(key text, home text, away text, at timestamptz)
      join public.provider_ids h on h.provider = 'highlightly' and h.entity_type = 'team' and h.provider_key = x.home
      join public.provider_ids a on a.provider = 'highlightly' and a.entity_type = 'team' and a.provider_key = x.away
      join public.matches m on m.home_team_id = h.entity_id and m.away_team_id = a.entity_id and m.kickoff_at between x.at - interval '36 hours' and x.at + interval '36 hours'
      where x.key ~ '^\d{1,15}$' and not exists (select 1 from public.provider_ids i where i.entity_type = 'match' and i.provider = 'highlightly' and i.entity_id = m.id)
      order by m.id, abs(extract(epoch from m.kickoff_at - x.at))
      on conflict (provider, entity_type, provider_key) do nothing;
    get diagnostics n = row_count;
    return n;
  end if;
  if p_kind not in ('detail', 'lineups') or jsonb_typeof(p) <> 'object' then raise exception 'Loại dữ liệu không hợp lệ' using errcode = '22023'; end if;
  -- Chỉ nhận cho trận vừa được giao việc, trong hai mươi phút.
  if not exists (select 1 from public.detail_calls c where c.match_id = p_match_id and c.kind = p_kind and c.at > now() - interval '20 minutes') then return 0; end if;
  if p_kind = 'detail' then
    if jsonb_typeof(p -> 'events') is distinct from 'array' then raise exception 'Thiếu sự kiện' using errcode = '22023'; end if;
    -- Tỉ số lúc đang đá. Kết quả cuối và việc chấm vẫn theo nguồn chính. Chạy trước khi ghi phút mới, vì bản cũ nhận ra nhờ phút lùi lại.
    perform public.fast_apply(p_match_id, p ->> 'phase', case when p -> 'score' ->> 0 ~ '^\d{1,2}$' then (p -> 'score' ->> 0)::int end, case when p -> 'score' ->> 1 ~ '^\d{1,2}$' then (p -> 'score' ->> 1)::int end, mark, false);
    insert into public.match_details as d (match_id, source_key, events, stats, shots, clock, clock_at, events_at)
      values (p_match_id, 'highlightly', p -> 'events', nullif(p -> 'stats', 'null'), nullif(p -> 'shots', 'null'), mark, case when mark is not null then now() end, now())
      on conflict (match_id) do update set events = excluded.events, stats = coalesce(excluded.stats, d.stats), shots = coalesce(excluded.shots, d.shots), events_at = excluded.events_at,
        clock = case when excluded.clock is null or excluded.clock < d.clock and d.clock_at > now() - interval '2 minutes' then d.clock else excluded.clock end,
        clock_at = case when excluded.clock is null or excluded.clock < d.clock and d.clock_at > now() - interval '2 minutes' then d.clock_at else excluded.clock_at end;
  else
    if jsonb_typeof(p -> 'home') is distinct from 'object' or jsonb_typeof(p -> 'away') is distinct from 'object' then raise exception 'Thiếu đội hình' using errcode = '22023'; end if;
    insert into public.match_details as d (match_id, source_key, lineups, lineups_at) values (p_match_id, 'highlightly', p, now())
      on conflict (match_id) do update set lineups = excluded.lineups, lineups_at = excluded.lineups_at;
  end if;
  return 1;
end $$;

create or replace function public.detail_plan(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cap constant integer := public.detail_cap();
  most constant integer := 200;    -- số trận mỗi ngày được giữ phần, theo thứ tự ưu tiên của giải
  today date := (p_now at time zone 'utc')::date;
  used integer; held integer; gap interval := public.detail_pace(p_now); j record;
begin
  perform pg_advisory_xact_lock(hashtext('detail_plan'));
  select count(*) into used from public.detail_calls where (at at time zone 'utc')::date = today;
  if used >= cap then return null; end if;

  create temp table if not exists pg_temp.detail_pick (id bigint, kickoff_at timestamptz, status text, rank int, league_key text, day date, k text, has_lineups boolean, ended timestamptz, last_detail timestamptz, tries_after int, boarded boolean, fresh boolean) on commit drop;
  truncate pg_temp.detail_pick;
  insert into pg_temp.detail_pick
    select r.id, r.kickoff_at, r.status, r.rank, r.league_key, r.day,
      (select i.provider_key from public.provider_ids i where i.entity_type = 'match' and i.provider = 'highlightly' and i.entity_id = r.id limit 1),
      exists (select 1 from public.match_details d where d.match_id = r.id and d.lineups is not null), e.ended,
      (select max(c.at) from public.detail_calls c where c.match_id = r.id and c.kind = 'detail'),
      (select count(*) from public.detail_calls c where c.match_id = r.id and c.kind = 'detail' and c.at >= e.ended),
      exists (select 1 from public.live_fast f where f.match_id = r.id and f.board_at > p_now - interval '150 seconds'),
      exists (select 1 from public.match_moments x where x.match_id = r.id and x.at > p_now - interval '4 minutes')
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
    select 1 as pri, 'find' as kind, null::bigint as match_id, null::text as k, p.league_key, p.day, min(p.rank) as rank, min(p.kickoff_at) as kickoff_at, true as must, null::timestamptz as waited
      from pg_temp.detail_pick p where p.k is null and p.kickoff_at < p_now + interval '75 minutes'
        and (select count(*) from public.detail_calls c where c.kind = 'find' and c.league_key = p.league_key and c.day = p.day) < 3
        and not exists (select 1 from public.detail_calls c where c.kind = 'find' and c.league_key = p.league_key and c.day = p.day and c.at > p_now - interval '40 minutes')
      group by p.league_key, p.day
    union all
    -- 2. Trận vừa xong: sự kiện và thống kê đầy đủ. Lượt trước hỏng thì thử lại, tối đa ba lần.
    select 2, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, true, null from pg_temp.detail_pick p
      where p.k is not null and p.ended <= p_now and (p.tries_after = 0 or (p.tries_after < 3 and p.last_detail < p_now - interval '10 minutes'
        and not exists (select 1 from public.match_details d where d.match_id = p.id and d.events_at >= p.ended)))
    union all
    -- 3. Đội hình: có từ khoảng một giờ tới nửa giờ trước trận.
    select 3, 'lineups', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, true, null from pg_temp.detail_pick p
      where p.k is not null and not p.has_lineups and p.kickoff_at < p_now + interval '55 minutes'
        and (select count(*) from public.detail_calls c where c.match_id = p.id and c.kind = 'lineups') < 12
        and not exists (select 1 from public.detail_calls c where c.match_id = p.id and c.kind = 'lineups' and c.at > p_now - interval '9 minutes')
    union all
    -- 4. Vừa có bàn, hay vừa nghỉ giữa hiệp.
    select 4, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false, null from pg_temp.detail_pick p
      where p.k is not null and p.status in ('live', 'halftime') and exists (
        select 1 from (select x.at, x.status, x.home_score + x.away_score as goals, lag(x.home_score + x.away_score, 1, 0) over (order by x.id) as was from public.match_moments x where x.match_id = p.id) x
        where (x.goals <> x.was or x.status = 'halftime') and x.at > coalesce(p.last_detail, '-infinity'))
    union all
    -- 5. Xem lại sau trận một lần: nguồn hay chỉnh thống kê.
    select 5, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false, null from pg_temp.detail_pick p
      where p.k is not null and p.tries_after = 1 and p.ended < p_now - interval '40 minutes'
    union all
    -- 6. Đều đặn trong trận, kể cả lúc vừa tới giờ bóng lăn và lúc nghỉ. Giải chỉ có một trận đang đá thì tỉ số trên trang lấy từ đây.
    -- Trận đã có bảng tỉ số cả giải lo phần tỉ số: ba phút một lần cho thẻ và thống kê, dày hơn khi vừa có bàn để lấy tên người ghi.
    select 6, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false, coalesce(p.last_detail, p.kickoff_at) from pg_temp.detail_pick p
      where p.k is not null and (p.status in ('live', 'halftime') or (p.status = 'scheduled' and p.kickoff_at > p_now - interval '3 hours'))
        and used + held < cap - 300 and greatest(p.last_detail, p.kickoff_at) < p_now - case when p.boarded and not p.fresh then interval '3 minutes' when p.boarded or p.status = 'halftime' then greatest(gap, interval '50 seconds') else gap end
  ) x where x.must or used + held < cap
  order by x.pri, x.waited nulls first, x.rank, x.kickoff_at, x.match_id limit 1;
  if not found then return null; end if;

  insert into public.detail_calls (at, kind, match_id, league_key, day) values (p_now, j.kind, j.match_id, j.league_key, j.day);
  return jsonb_build_object('kind', j.kind, 'match_id', j.match_id, 'key', j.k, 'league', j.league_key, 'day', j.day, 'used', used + 1);
end $$;
commit;
