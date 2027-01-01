-- Trận đã hết giờ theo nguồn nhanh. Chỉ để trang ghi "Kết thúc": kết quả chính thức, bảng xếp hạng và việc chấm vẫn chờ nguồn chính.
-- Ngày 01/01/2027 football-data.org còn báo "đang đá" hơn bốn mươi phút sau khi trận Millwall – Wolverhampton đã xong.
begin;
alter table public.match_details add column ended_at timestamptz;
comment on column public.match_details.ended_at is 'Lần đầu nguồn nhanh báo hết trận, chưa bị báo lại là đang đá. Không phải kết quả chính thức.';

-- Nguồn có lúc trả bản cũ vài giây, nên nghe "đang đá" lại thì xoá mốc; trang chỉ tin khi mốc đã giữ được một lúc. Máy tỉ số bản cũ không gửi `done` thì bỏ qua.
create function public.fast_over(p_id bigint, p_done boolean) returns void
language sql security definer set search_path = '' as $$
  update public.match_details d set ended_at = case when p_done then now() end from public.matches m
    where d.match_id = p_id and m.id = p_id and m.status in ('live', 'halftime') and p_done is not null and p_done is distinct from (d.ended_at is not null)
$$;
revoke execute on function public.fast_over(bigint, boolean) from public, anon, authenticated;

create or replace function public.board_save(p_key text, p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  if not public.live_key_ok(p_key) then raise exception 'Khoá không đúng' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 400 or length(p::text) > 60000 then raise exception 'Bảng tỉ số không hợp lệ' using errcode = '22023'; end if;
  for r in
    select i.entity_id as id, x.phase, x.home, x.away, x.clock, x.done
    from jsonb_to_recordset(p) as x(key text, phase text, home integer, away integer, clock integer, done boolean)
    join public.provider_ids i on i.provider = 'highlightly' and i.entity_type = 'match' and i.provider_key = x.key
    join public.matches m on m.id = i.entity_id join public.seasons s on s.id = m.season_id join public.detail_leagues l on l.competition_id = s.competition_id
    where exists (select 1 from public.detail_calls c where c.kind = 'board' and c.league_key = l.league_key and c.at > now() - interval '5 minutes')
    order by i.entity_id
  loop
    if public.fast_apply(r.id, r.phase, r.home, r.away, r.clock, true) then n := n + 1; end if;
    perform public.fast_over(r.id, r.done);
  end loop;
  return n;
end $$;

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
    perform public.fast_over(p_match_id, (p -> 'done') = 'true');
  else
    if jsonb_typeof(p -> 'home') is distinct from 'object' or jsonb_typeof(p -> 'away') is distinct from 'object' then raise exception 'Thiếu đội hình' using errcode = '22023'; end if;
    insert into public.match_details as d (match_id, source_key, lineups, lineups_at) values (p_match_id, 'highlightly', p, now())
      on conflict (match_id) do update set lineups = excluded.lineups, lineups_at = excluded.lineups_at;
  end if;
  return 1;
end $$;

commit;
