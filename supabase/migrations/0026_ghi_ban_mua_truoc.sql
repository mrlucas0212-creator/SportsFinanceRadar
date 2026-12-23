-- Tổng số bàn của cầu thủ trong các mùa đã khép lại, từ danh sách ghi bàn của football-data.org (gói miễn phí cho ba mùa gần nhất).
-- Nguồn không cho bàn thắng theo từng trận, nên chỉ có tổng cả mùa. Chỉ giữ cầu thủ đang có trong kho (đang thuộc đội hình một giải đã nạp).
begin;

create table public.player_past_seasons (
  id bigint generated always as identity primary key,
  player_id bigint not null references public.players (id),
  competition_id bigint not null references public.competitions (id),
  season_year int not null check (season_year between 1990 and 2100),  -- năm bắt đầu mùa: 2025 là mùa 2025/26
  team_id bigint references public.teams (id),                         -- trống khi đội mùa đó không còn trong kho
  played int not null check (played >= 0),
  goals int not null check (goals >= 0),
  assists int check (assists >= 0),
  penalties int check (penalties >= 0),
  source_key text not null references public.data_sources (key),
  recorded_at timestamptz not null default now(),
  unique (source_key, competition_id, season_year, player_id)
);
create index player_past_seasons_year on public.player_past_seasons (season_year, player_id);

alter table public.player_past_seasons enable row level security;
-- Người đọc chỉ thấy số của nguồn đã được duyệt hiển thị.
create policy player_past_seasons_read on public.player_past_seasons for select to anon, authenticated
  using (exists (select 1 from public.data_sources s where s.key = source_key and s.may_display));
revoke all on public.player_past_seasons from anon, authenticated, service_role;
grant select on public.player_past_seasons to anon, authenticated;
grant select, insert on public.player_past_seasons to service_role;
create trigger player_past_seasons_append_only before update or delete or truncate on public.player_past_seasons
  for each statement execute function public.forbid_change();

-- p_season_key: mã mùa hiện tại của giải (để biết giải nào). p_year: năm bắt đầu của mùa cũ.
-- p_rows: [{"player_key", "team_key", "played", "goals", "assists", "penalties"}]. Cầu thủ chưa có mã thì bỏ qua; đã có dòng thì giữ nguyên.
create function public.ingest_past_scorers(p_source text, p_season_key text, p_year int, p_rows jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_competition bigint; v_player bigint; v_team bigint; x jsonb; n int;
  n_added int := 0; n_same int := 0; n_skipped int := 0;
begin
  select s.competition_id into v_competition from public.provider_ids i join public.seasons s on s.id = i.entity_id
    where i.provider = p_source and i.entity_type = 'season' and i.provider_key = p_season_key;
  if v_competition is null then raise exception 'Chưa khai báo mùa % của %', p_season_key, p_source using errcode = 'no_data_found'; end if;
  for x in select value from jsonb_array_elements(p_rows) loop
    select entity_id into v_player from public.provider_ids where provider = p_source and entity_type = 'player' and provider_key = x ->> 'player_key';
    if v_player is null then n_skipped := n_skipped + 1; continue; end if;
    v_team := (select entity_id from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = x ->> 'team_key');
    insert into public.player_past_seasons (player_id, competition_id, season_year, team_id, played, goals, assists, penalties, source_key)
      values (v_player, v_competition, p_year, v_team, (x ->> 'played')::int, (x ->> 'goals')::int, (x ->> 'assists')::int, (x ->> 'penalties')::int, p_source)
      on conflict (source_key, competition_id, season_year, player_id) do nothing;
    get diagnostics n = row_count;
    if n = 1 then n_added := n_added + 1; else n_same := n_same + 1; end if;
  end loop;
  return jsonb_build_object('added', n_added, 'unchanged', n_same, 'skipped', n_skipped);
end $$;
revoke execute on function public.ingest_past_scorers(text, text, int, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_past_scorers(text, text, int, jsonb) to service_role;

commit;
