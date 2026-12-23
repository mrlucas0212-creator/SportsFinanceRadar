-- Kết quả các mùa trước giữa những đội đang có trong kho, để trang trận kể lịch sử đối đầu.
-- Chỉ giữ ngày, hai đội và tỉ số 90 phút. Trận có đội đã rời giải (không có trong bảng đội) thì không lưu.
begin;

create table public.past_results (
  id bigint generated always as identity primary key,
  competition_id bigint not null references public.competitions (id),
  season_year int not null check (season_year between 1990 and 2100),  -- năm bắt đầu mùa: 2025 là mùa 2025/26
  played_on date not null,
  home_team_id bigint not null references public.teams (id),
  away_team_id bigint not null references public.teams (id),
  home_score int not null check (home_score >= 0),
  away_score int not null check (away_score >= 0),
  source_key text not null references public.data_sources (key),
  provider_key text not null,
  recorded_at timestamptz not null default now(),
  unique (source_key, provider_key),
  check (home_team_id <> away_team_id)
);
create index past_results_home on public.past_results (home_team_id, away_team_id);
create index past_results_away on public.past_results (away_team_id, home_team_id);

alter table public.past_results enable row level security;
-- Người đọc chỉ thấy kết quả của nguồn đã được duyệt hiển thị.
create policy past_results_read on public.past_results for select to anon, authenticated
  using (exists (select 1 from public.data_sources s where s.key = source_key and s.may_display));
revoke all on public.past_results from anon, authenticated, service_role;
grant select on public.past_results to anon, authenticated;
grant select, insert on public.past_results to service_role;
create trigger past_results_append_only before update or delete or truncate on public.past_results
  for each statement execute function public.forbid_change();

-- p_season_key: mã mùa hiện tại của giải (để biết giải nào). p_rows: [{"key", "year", "played_on", "home_key", "away_key", "home_score", "away_score"}].
-- Trận đã có thì bỏ qua; trận có đội chưa có mã thì bỏ qua.
create function public.ingest_past_results(p_source text, p_season_key text, p_rows jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_competition bigint; v_home bigint; v_away bigint; x jsonb; n int;
  n_added int := 0; n_same int := 0; n_skipped int := 0;
begin
  select s.competition_id into v_competition from public.provider_ids i join public.seasons s on s.id = i.entity_id
    where i.provider = p_source and i.entity_type = 'season' and i.provider_key = p_season_key;
  if v_competition is null then raise exception 'Chưa khai báo mùa % của %', p_season_key, p_source using errcode = 'no_data_found'; end if;
  for x in select value from jsonb_array_elements(p_rows) loop
    select entity_id into v_home from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = x ->> 'home_key';
    select entity_id into v_away from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = x ->> 'away_key';
    if v_home is null or v_away is null then n_skipped := n_skipped + 1; continue; end if;
    insert into public.past_results (competition_id, season_year, played_on, home_team_id, away_team_id, home_score, away_score, source_key, provider_key)
      values (v_competition, (x ->> 'year')::int, (x ->> 'played_on')::date, v_home, v_away, (x ->> 'home_score')::int, (x ->> 'away_score')::int, p_source, x ->> 'key')
      on conflict (source_key, provider_key) do nothing;
    get diagnostics n = row_count;
    if n = 1 then n_added := n_added + 1; else n_same := n_same + 1; end if;
  end loop;
  return jsonb_build_object('added', n_added, 'unchanged', n_same, 'skipped', n_skipped);
end $$;
revoke execute on function public.ingest_past_results(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_past_results(text, text, jsonb) to service_role;

commit;
