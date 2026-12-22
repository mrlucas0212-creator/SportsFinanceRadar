-- Ngoại hạng Anh từ football-data.org: khai báo giải và mùa, đội hình theo mùa, hàm nạp; bật hiển thị nguồn.
-- Điều khoản đọc và được chủ trang duyệt ngày 22/12/2026: phải ghi nguồn, không dùng huy hiệu, không phát lại dữ liệu.
begin;

update public.data_sources set may_display = true, may_redistribute = false, terms_checked_at = '2026-12-22',
  terms_url = 'https://www.football-data.org/about', attribution = 'Football data provided by the Football-Data.org API'
  where key = 'football-data-org';

insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, country_code, tier, format, is_focus)
  select id, 'ngoai-hang-anh', 'premier-league', 'Ngoại hạng Anh', 'Premier League', 'GB', 1, 'league', true
  from public.sports where slug = 'football' on conflict do nothing;
insert into public.seasons (competition_id, label, start_date, end_date)
  select id, '2026/27', '2026-08-21', '2027-05-30' from public.competitions where slug_en = 'premier-league' on conflict do nothing;
insert into public.source_priorities (competition_id, source_key, priority)
  select id, 'football-data-org', 1 from public.competitions where slug_en = 'premier-league' on conflict do nothing;
insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
  select 'season', s.id, 'football-data-org', '2021:2026'
  from public.seasons s join public.competitions c on c.id = s.competition_id
  where c.slug_en = 'premier-league' and s.label = '2026/27' on conflict do nothing;

create table public.season_squads (
  season_id bigint not null references public.seasons (id),
  team_id bigint not null references public.teams (id),
  player_id bigint not null references public.players (id),
  source_key text not null references public.data_sources (key),
  is_current boolean not null default true, -- false: từng có trong danh sách mùa này, nay không còn
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (season_id, team_id, player_id)
);
create index season_squads_player_idx on public.season_squads (player_id);

-- Nhận đội hình một đội (NormalizedSquad kèm slug). Chỉ nguồn ưu tiên số một của giải được tạo đội và cầu thủ mới;
-- nguồn khác gặp đội lạ thì xếp hàng chờ người duyệt, gặp cầu thủ lạ thì bỏ qua và đếm.
create function public.ingest_squad(p_source text, p_season_key text, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_season bigint; v_competition bigint; v_sport bigint; v_team bigint; v_player bigint;
  v_primary boolean; v_born date; v_slug text; x jsonb;
  seen bigint[] := '{}'; n_new int := 0; n_changed int := 0; n_left int := 0; n_skipped int := 0;
begin
  select i.entity_id, s.competition_id, c.sport_id into v_season, v_competition, v_sport
    from public.provider_ids i join public.seasons s on s.id = i.entity_id join public.competitions c on c.id = s.competition_id
    where i.provider = p_source and i.entity_type = 'season' and i.provider_key = p_season_key;
  if v_season is null then raise exception 'Chưa khai báo mùa % của %', p_season_key, p_source using errcode = 'no_data_found'; end if;
  v_primary := p_source = (select source_key from public.source_priorities where competition_id = v_competition order by priority limit 1);
  perform pg_advisory_xact_lock(hashtextextended('squad:' || p_source, 0));

  select entity_id into v_team from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = p #>> '{team,key}';
  if v_team is null then
    if v_primary is not true then
      perform public.queue_review(p_source, 'team', p #>> '{team,key}', p #>> '{team,name}', jsonb_build_object('season_key', p_season_key));
      return jsonb_build_object('queued', true, 'added', 0, 'changed', 0, 'left', 0, 'skipped', 0);
    end if;
    v_slug := p #>> '{team,slug}';
    if exists (select 1 from public.teams where v_slug in (slug_vi, slug_en)) then v_slug := v_slug || '-' || (p #>> '{team,key}'); end if;
    insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en, short_name)
      values (v_sport, v_slug, v_slug, p #>> '{team,name}', p #>> '{team,name}', p #>> '{team,short_name}') returning id into v_team;
    insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('team', v_team, p_source, p #>> '{team,key}');
  end if;

  for x in select value from jsonb_array_elements(p -> 'players') loop
    v_born := (x ->> 'born')::date;
    select entity_id into v_player from public.provider_ids where provider = p_source and entity_type = 'player' and provider_key = x ->> 'key';
    if v_player is null then
      if v_primary is not true then n_skipped := n_skipped + 1; continue; end if;
      v_slug := x ->> 'slug';
      if exists (select 1 from public.players where slug = v_slug) then v_slug := v_slug || '-' || (x ->> 'key'); end if;
      insert into public.players (slug, full_name, birth_date, birth_date_precision, birth_date_source, position)
        values (v_slug, x ->> 'name', v_born, case when v_born is null then 'unknown' else 'day' end,
          case when v_born is null then null else p_source end, x ->> 'position') returning id into v_player;
      insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('player', v_player, p_source, x ->> 'key');
      n_new := n_new + 1;
    elsif v_primary then
      -- Ngày sinh do nguồn khác hoặc người sửa ghi thì giữ nguyên. Nguồn bỗng thiếu ngày thì không xoá ngày đang có.
      update public.players pl set full_name = x ->> 'name', position = x ->> 'position',
          birth_date = case when keep then pl.birth_date else v_born end,
          birth_date_precision = case when keep then pl.birth_date_precision else 'day' end,
          birth_date_source = case when keep then pl.birth_date_source else p_source end
        from (select v_born is null or coalesce(birth_date_source, p_source) <> p_source as keep from public.players where id = v_player) k
        where pl.id = v_player and ((pl.full_name, pl.position) is distinct from (x ->> 'name', x ->> 'position')
          or (not keep and pl.birth_date is distinct from v_born));
      if found then n_changed := n_changed + 1; end if;
    end if;
    insert into public.season_squads as q (season_id, team_id, player_id, source_key) values (v_season, v_team, v_player, p_source)
      on conflict (season_id, team_id, player_id) do update set is_current = true, last_seen_at = now();
    seen := seen || v_player;
  end loop;

  -- Danh sách ngắn bất thường là nguồn thiếu dữ liệu, không phải cả đội đã rời đi.
  if cardinality(seen) >= 11 then
    update public.season_squads set is_current = false
      where season_id = v_season and team_id = v_team and source_key = p_source and is_current and player_id <> all (seen);
    get diagnostics n_left = row_count;
  end if;
  return jsonb_build_object('queued', false, 'added', n_new, 'changed', n_changed, 'left', n_left, 'skipped', n_skipped);
end $$;

-- Nhiều trận trong một lần gọi. `changed` là số trận mới hoặc có gì đó đổi.
create function public.ingest_matches(p_source text, p_rows jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  x jsonb; n_queued int := 0; n_changed int := 0; was jsonb;
begin
  for x in select value from jsonb_array_elements(p_rows) loop
    select to_jsonb(m) - 'updated_at' into was from public.matches m join public.provider_ids i on i.entity_id = m.id
      where i.entity_type = 'match' and i.provider = p_source and i.provider_key = x ->> 'provider_key';
    if public.ingest_match(p_source, x) = 'queued' then n_queued := n_queued + 1; continue; end if;
    if was is distinct from (select to_jsonb(m) - 'updated_at' from public.matches m join public.provider_ids i on i.entity_id = m.id
      where i.entity_type = 'match' and i.provider = p_source and i.provider_key = x ->> 'provider_key') then n_changed := n_changed + 1; end if;
  end loop;
  return jsonb_build_object('queued', n_queued, 'changed', n_changed);
end $$;

alter table public.season_squads enable row level security;
revoke all on public.season_squads from anon, authenticated, service_role;
grant select, insert, update, delete on public.season_squads to service_role;
grant select on public.season_squads to anon, authenticated;
create policy season_squads_read on public.season_squads for select to anon, authenticated using (true);

revoke execute on function public.ingest_squad(text, text, jsonb), public.ingest_matches(text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_squad(text, text, jsonb), public.ingest_matches(text, jsonb) to service_role;

commit;
