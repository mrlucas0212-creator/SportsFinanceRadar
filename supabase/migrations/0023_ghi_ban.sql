-- Số liệu ghi bàn của cầu thủ theo mùa, từ danh sách ghi bàn của football-data.org (gói miễn phí).
-- Bảng chỉ-thêm: mỗi lần con số của một cầu thủ đổi thì thêm một dòng. Nhờ vậy có luôn lịch sử theo thời gian
-- (bàn thắng tích luỹ qua từng lần chụp) mà không cần nguồn sự kiện từng trận.
begin;

create table public.player_season_stats (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons (id),
  player_id bigint not null references public.players (id),
  team_id bigint not null references public.teams (id),
  played int not null check (played >= 0),
  goals int not null check (goals >= 0),
  assists int check (assists >= 0),      -- gói miễn phí thường để trống
  penalties int check (penalties >= 0),  -- số bàn từ phạt đền, nằm trong goals
  source_key text not null references public.data_sources (key),
  recorded_at timestamptz not null default now()
);
create index player_season_stats_latest on public.player_season_stats (season_id, player_id, recorded_at desc);

alter table public.player_season_stats enable row level security;
-- Người đọc chỉ thấy số của nguồn đã được duyệt hiển thị.
create policy player_season_stats_read on public.player_season_stats for select to anon, authenticated
  using (exists (select 1 from public.data_sources s where s.key = source_key and s.may_display));
revoke all on public.player_season_stats from anon, authenticated, service_role;
grant select on public.player_season_stats to anon, authenticated;
grant select, insert on public.player_season_stats to service_role;
create trigger player_season_stats_append_only before update or delete or truncate on public.player_season_stats
  for each statement execute function public.forbid_change();

-- Con số mới nhất của từng cầu thủ trong từng mùa.
create view public.current_player_season_stats with (security_invoker = true) as
  select distinct on (season_id, player_id) season_id, player_id, team_id, played, goals, assists, penalties, source_key, recorded_at
  from public.player_season_stats order by season_id, player_id, recorded_at desc, id desc;
revoke all on public.current_player_season_stats from anon, authenticated, service_role;
grant select on public.current_player_season_stats to anon, authenticated, service_role;

-- p_rows: [{"player_key", "team_key", "played", "goals", "assists", "penalties"}]. Cầu thủ hoặc đội chưa có mã (chưa nằm trong đội hình đã nạp) thì bỏ qua.
create function public.ingest_scorers(p_source text, p_season_key text, p_rows jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_season bigint; v_player bigint; v_team bigint; x jsonb; last record;
  n_added int := 0; n_same int := 0; n_skipped int := 0;
begin
  select entity_id into v_season from public.provider_ids where provider = p_source and entity_type = 'season' and provider_key = p_season_key;
  if v_season is null then raise exception 'Chưa khai báo mùa % của %', p_season_key, p_source using errcode = 'no_data_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('scorers:' || p_source || ':' || p_season_key, 0));
  for x in select value from jsonb_array_elements(p_rows) loop
    select entity_id into v_player from public.provider_ids where provider = p_source and entity_type = 'player' and provider_key = x ->> 'player_key';
    select entity_id into v_team from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = x ->> 'team_key';
    if v_player is null or v_team is null then n_skipped := n_skipped + 1; continue; end if;
    select team_id, played, goals, assists, penalties into last from public.player_season_stats
      where season_id = v_season and player_id = v_player order by recorded_at desc, id desc limit 1;
    if found and (last.team_id, last.played, last.goals, last.assists, last.penalties)
        is not distinct from (v_team, (x ->> 'played')::int, (x ->> 'goals')::int, (x ->> 'assists')::int, (x ->> 'penalties')::int) then
      n_same := n_same + 1;
      continue;
    end if;
    insert into public.player_season_stats (season_id, player_id, team_id, played, goals, assists, penalties, source_key)
      values (v_season, v_player, v_team, (x ->> 'played')::int, (x ->> 'goals')::int, (x ->> 'assists')::int, (x ->> 'penalties')::int, p_source);
    n_added := n_added + 1;
  end loop;
  return jsonb_build_object('added', n_added, 'unchanged', n_same, 'skipped', n_skipped);
end $$;
revoke execute on function public.ingest_scorers(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_scorers(text, text, jsonb) to service_role;

commit;
