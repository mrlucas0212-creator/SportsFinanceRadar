-- Tỉ số nhanh: lượt hỏi chi tiết (Highlightly) vốn đã kèm tỉ số và trạng thái, nay dùng luôn cho trận đang đá.
-- Đo tối 28/12/2026: nguồn chính (football-data.org) báo bàn thắng chậm khoảng tám phút so với phút ghi bàn.
begin;
-- Tỉ số gần nhất từ nguồn nhanh. Không vai trò nào đọc hay ghi thẳng.
create table public.live_fast (
  match_id bigint primary key references public.matches (id) on delete cascade,
  status text not null check (status in ('live', 'halftime')),
  home_score smallint not null check (home_score >= 0),
  away_score smallint not null check (away_score >= 0),
  at timestamptz not null default now()
);
alter table public.live_fast enable row level security;
revoke all on public.live_fast from anon, authenticated, service_role;

-- Nguồn chính chậm hơn nên mỗi lượt của nó sẽ kéo tỉ số lùi. Trong mười hai phút kể từ lần nghe nguồn nhanh, tỉ số đang đá theo nguồn nhanh.
-- Trận xong, hoãn hay huỷ thì theo nguồn chính ngay.
create function public.keep_fast_score() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f public.live_fast;
begin
  if new.status in ('scheduled', 'live', 'halftime') then
    select * into f from public.live_fast x where x.match_id = new.id and x.at > now() - interval '12 minutes';
    if found then new.status := f.status; new.home_score := f.home_score; new.away_score := f.away_score; end if;
  end if;
  return new;
end $$;
revoke execute on function public.keep_fast_score() from public, anon, authenticated;
create trigger matches_fast_score before update on public.matches for each row execute function public.keep_fast_score();

create or replace function public.detail_save(p_key text, p_kind text, p_match_id bigint, p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer := 0;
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
    insert into public.match_details as d (match_id, source_key, events, stats, shots, clock, events_at)
      values (p_match_id, 'highlightly', p -> 'events', nullif(p -> 'stats', 'null'), nullif(p -> 'shots', 'null'), case when p ->> 'clock' ~ '^\d{1,3}$' then least((p ->> 'clock')::int, 130) end, now())
      on conflict (match_id) do update set events = excluded.events, stats = coalesce(excluded.stats, d.stats), shots = coalesce(excluded.shots, d.shots), clock = coalesce(excluded.clock, d.clock), events_at = excluded.events_at;
    -- Tỉ số lúc đang đá. Kết quả cuối và việc chấm vẫn theo nguồn chính. Nguồn này báo trạng thái lạ (hiệp phụ, hoãn) thì trả quyền cho nguồn chính.
    if p ->> 'phase' in ('live', 'halftime') and p -> 'score' ->> 0 ~ '^\d{1,2}$' and p -> 'score' ->> 1 ~ '^\d{1,2}$' then
      insert into public.live_fast as f (match_id, status, home_score, away_score, at) values (p_match_id, p ->> 'phase', (p -> 'score' ->> 0)::int, (p -> 'score' ->> 1)::int, now())
        on conflict (match_id) do update set status = excluded.status, home_score = excluded.home_score, away_score = excluded.away_score, at = excluded.at;
      update public.matches m set status = f.status, home_score = f.home_score, away_score = f.away_score from public.live_fast f
        where f.match_id = p_match_id and m.id = p_match_id and m.status in ('scheduled', 'live', 'halftime') and m.kickoff_at between now() - interval '6 hours' and now() + interval '2 minutes'
          and (m.status, m.home_score, m.away_score) is distinct from (f.status, f.home_score::integer, f.away_score::integer);
    else
      delete from public.live_fast where match_id = p_match_id;
    end if;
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
  cap constant integer := 3500;    -- gói Pro 7.500 lượt mỗi ngày dùng chung cho mọi môn; phần còn lại dành cho các môn khác và việc kiểm tay
  most constant integer := 200;    -- số trận mỗi ngày được giữ phần, theo thứ tự ưu tiên của giải
  today date := (p_now at time zone 'utc')::date;
  used integer; held integer; ahead integer; gap interval; j record;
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

  -- Mỗi trận chưa xong còn bao nhiêu phút phải theo. Đủ lượt cho nhịp mỗi phút thì hỏi mỗi phút, không thì hai phút.
  select coalesce(sum(greatest(0, 120 - greatest(0, extract(epoch from p_now - kickoff_at) / 60))), 0)::int into ahead from pg_temp.detail_pick where day = today and ended is null;
  gap := case when used + held + ahead < cap - 300 then interval '50 seconds' else interval '110 seconds' end;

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
    -- 6. Đều đặn trong trận, kể cả lúc vừa tới giờ bóng lăn và lúc nghỉ: tỉ số trên trang lấy từ đây.
    select 6, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false, coalesce(p.last_detail, p.kickoff_at) from pg_temp.detail_pick p
      where p.k is not null and (p.status in ('live', 'halftime') or (p.status = 'scheduled' and p.kickoff_at > p_now - interval '3 hours'))
        and used + held < cap - 300 and greatest(p.last_detail, p.kickoff_at) < p_now - gap
  ) x where x.must or used + held < cap
  order by x.pri, x.waited nulls first, x.rank, x.kickoff_at, x.match_id limit 1;
  if not found then return null; end if;

  insert into public.detail_calls (at, kind, match_id, league_key, day) values (p_now, j.kind, j.match_id, j.league_key, j.day);
  return jsonb_build_object('kind', j.kind, 'match_id', j.match_id, 'key', j.k, 'league', j.league_key, 'day', j.day, 'used', used + 1);
end $$;
commit;
