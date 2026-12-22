-- Đa nguồn: nhiều nhà cung cấp cùng mô tả một trận. Thêm mảng tài chính: chỉ số, giá trị theo thời gian, câu hỏi theo ngưỡng.
begin;

create table public.data_sources (
  key text primary key check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  terms_url text not null,
  attribution text,
  may_display boolean not null default false,      -- được hiện số gốc trên trang
  may_redistribute boolean not null default false, -- được phát lại qua API, CSV, tiện ích nhúng
  terms_checked_at date,
  check (terms_checked_at is not null or not (may_display or may_redistribute)) -- chưa đọc điều khoản thì không hiện
);
insert into public.data_sources (key, name, terms_url) values
  ('api-football', 'API-Football', 'https://www.api-football.com/terms'),
  ('football-data-org', 'football-data.org', 'https://www.football-data.org/terms'),
  ('wikidata', 'Wikidata', 'https://www.wikidata.org/wiki/Wikidata:Licensing'),
  ('ecb', 'European Central Bank', 'https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html'),
  ('nyfed', 'Federal Reserve Bank of New York', 'https://www.newyorkfed.org/privacy/termsofuse.html'),
  ('bls', 'U.S. Bureau of Labor Statistics', 'https://www.bls.gov/bls/linksite.htm'),
  ('worldbank', 'World Bank', 'https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets');

alter table public.provider_ids add constraint provider_ids_source_fk foreign key (provider) references public.data_sources (key);
alter table public.raw_payloads add constraint raw_payloads_source_fk foreign key (provider) references public.data_sources (key);

-- Nguồn ưu tiên theo giải: số nhỏ được tin trước. Nguồn không khai báo xếp cuối.
create table public.source_priorities (
  competition_id bigint not null references public.competitions (id),
  source_key text not null references public.data_sources (key),
  priority int not null check (priority > 0),
  primary key (competition_id, source_key),
  unique (competition_id, priority)
);

-- Mỗi nguồn nói gì về một trận. Bảng matches giữ bản được chọn.
create table public.match_reports (
  match_id bigint not null references public.matches (id),
  source_key text not null references public.data_sources (key),
  kickoff_at timestamptz not null,
  status text not null check (status in ('scheduled', 'live', 'halftime', 'finished', 'postponed', 'cancelled')),
  minute int check (minute >= 0),
  round text,
  home_score int check (home_score >= 0),
  away_score int check (away_score >= 0),
  score_90 jsonb,
  reported_at timestamptz not null default now(),
  primary key (match_id, source_key),
  check ((home_score is null) = (away_score is null)),
  check (status <> 'finished' or home_score is not null)
);

create table public.entity_review_queue (
  id bigint generated always as identity primary key,
  source_key text not null references public.data_sources (key),
  entity_type text not null check (entity_type in ('season', 'team', 'match_conflict')),
  provider_key text not null,
  name text,
  context jsonb not null default '{}',
  status text not null default 'open' check (status in ('open', 'resolved')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (source_key, entity_type, provider_key)
);

create function public.queue_review(p_source text, p_type text, p_key text, p_name text, p_context jsonb) returns void
language sql set search_path = '' as $$
  insert into public.entity_review_queue (source_key, entity_type, provider_key, name, context)
  values (p_source, p_type, p_key, p_name, p_context)
  on conflict (source_key, entity_type, provider_key) do update
    set name = excluded.name, context = excluded.context, last_seen_at = now(), status = 'open'
$$;

-- Nhận một trận đã chuẩn hoá (NormalizedMatch trong worker/ingest/types.ts). Gọi lại bao nhiêu lần cũng ra cùng kết quả.
-- Trả 'saved', hoặc 'queued' khi chưa biết mùa hay đội: không tự tạo đội mới.
create function public.ingest_match(p_source text, p jsonb) returns text
language plpgsql set search_path = '' as $$
declare
  v_season bigint; v_home bigint; v_away bigint; v_match bigint; v_competition bigint;
  v_kickoff timestamptz := (p ->> 'kickoff_at')::timestamptz;
  v_season_key text := (p #>> '{competition,key}') || ':' || (p ->> 'season_key');
  best public.match_reports;
begin
  select entity_id into v_season from public.provider_ids where provider = p_source and entity_type = 'season' and provider_key = v_season_key;
  select entity_id into v_home from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = p #>> '{home,key}';
  select entity_id into v_away from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = p #>> '{away,key}';
  if v_season is null then
    perform public.queue_review(p_source, 'season', v_season_key, p #>> '{competition,name}', '{}');
  end if;
  if v_home is null then
    perform public.queue_review(p_source, 'team', p #>> '{home,key}', p #>> '{home,name}', jsonb_build_object('season_key', v_season_key));
  end if;
  if v_away is null then
    perform public.queue_review(p_source, 'team', p #>> '{away,key}', p #>> '{away,name}', jsonb_build_object('season_key', v_season_key));
  end if;
  if v_season is null or v_home is null or v_away is null then return 'queued'; end if;

  -- Hai nguồn báo cùng một trận cùng lúc thì lần lượt.
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':', 'match', v_season, v_home, v_away), 0));
  select entity_id into v_match from public.provider_ids where provider = p_source and entity_type = 'match' and provider_key = p ->> 'provider_key';
  if v_match is null then
    -- Nguồn khác đã có trận này? Cùng mùa, cùng sân nhà–khách, lệch không quá 3 ngày, và nguồn này chưa gắn với nó.
    select m.id into v_match from public.matches m
      where m.season_id = v_season and m.home_team_id = v_home and m.away_team_id = v_away
        and m.kickoff_at between v_kickoff - interval '3 days' and v_kickoff + interval '3 days'
        and not exists (select 1 from public.provider_ids i where i.entity_type = 'match' and i.entity_id = m.id and i.provider = p_source)
      order by abs(extract(epoch from m.kickoff_at - v_kickoff)) limit 1;
    if v_match is null then
      insert into public.matches (season_id, round, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en)
      select v_season, p ->> 'round', v_home, v_away, v_kickoff,
        concat_ws('-', h.slug_vi, a.slug_vi, to_char(v_kickoff at time zone 'UTC', 'YYYY-MM-DD')),
        concat_ws('-', h.slug_en, 'vs', a.slug_en, to_char(v_kickoff at time zone 'UTC', 'YYYY-MM-DD'))
      from public.teams h, public.teams a where h.id = v_home and a.id = v_away
      returning id into v_match;
    end if;
    insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('match', v_match, p_source, p ->> 'provider_key');
  end if;

  insert into public.match_reports as r (match_id, source_key, kickoff_at, status, minute, round, home_score, away_score, score_90)
  values (v_match, p_source, v_kickoff, p ->> 'status', (p ->> 'minute')::int, p ->> 'round',
    (p #>> '{score,home}')::int, (p #>> '{score,away}')::int, nullif(p -> 'score_90', 'null'))
  on conflict (match_id, source_key) do update set
    kickoff_at = excluded.kickoff_at, status = excluded.status, minute = excluded.minute, round = excluded.round,
    home_score = excluded.home_score, away_score = excluded.away_score, score_90 = excluded.score_90, reported_at = now();

  select competition_id into v_competition from public.seasons where id = v_season;
  select r.* into best from public.match_reports r
    left join public.source_priorities s on s.source_key = r.source_key and s.competition_id = v_competition
    where r.match_id = v_match order by s.priority nulls last, r.source_key limit 1;
  update public.matches m set kickoff_at = best.kickoff_at, status = best.status, minute = best.minute, round = best.round,
      home_score = best.home_score, away_score = best.away_score,
      extra = case when best.score_90 is null then m.extra - 'score_90' else m.extra || jsonb_build_object('score_90', best.score_90) end
    where m.id = v_match and (m.kickoff_at, m.status, m.minute, m.round, m.home_score, m.away_score, m.extra -> 'score_90')
      is distinct from (best.kickoff_at, best.status, best.minute, best.round, best.home_score, best.away_score, best.score_90);

  -- Hai nguồn cùng nói đã kết thúc mà khác tỉ số: để người xem. Khớp lại thì tự đóng.
  if exists (select 1 from public.match_reports r where r.match_id = v_match and r.status = 'finished' and best.status = 'finished'
             and (r.home_score, r.away_score) is distinct from (best.home_score, best.away_score)) then
    perform public.queue_review(best.source_key, 'match_conflict', v_match::text, null,
      (select jsonb_object_agg(r.source_key, r.home_score || '-' || r.away_score) from public.match_reports r
        where r.match_id = v_match and r.status = 'finished'));
  else
    update public.entity_review_queue set status = 'resolved'
      where entity_type = 'match_conflict' and provider_key = v_match::text and status = 'open';
  end if;
  return 'saved';
end $$;

-- Tài chính, kinh tế.
create table public.indicators (
  id bigint generated always as identity primary key,
  slug_vi text not null unique check (slug_vi ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_en text not null unique check (slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_vi text not null,
  name_en text not null,
  unit text not null,
  frequency text not null check (frequency in ('daily', 'monthly', 'yearly')),
  source_key text not null references public.data_sources (key),
  provider_key text not null,
  created_at timestamptz not null default now(),
  unique (source_key, provider_key)
);

-- Chỉ-thêm: số liệu kinh tế hay được sửa lại sau khi công bố, nên mỗi lần sửa là một dòng mới.
create table public.observations (
  id bigint generated always as identity primary key,
  indicator_id bigint not null references public.indicators (id),
  period date not null,
  value numeric not null,
  fetched_at timestamptz not null default clock_timestamp()
);
create index observations_latest_idx on public.observations (indicator_id, period desc, id desc);

create function public.is_displayable_indicator(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.indicators i join public.data_sources s on s.key = i.source_key where i.id = p_id and s.may_display)
$$;

-- Ghi các giá trị mới hoặc đã đổi; trả số dòng thêm.
create function public.ingest_observations(p_source text, p_key text, p_rows jsonb) returns int
language plpgsql set search_path = '' as $$
declare
  v_id bigint;
  n int;
begin
  select id into v_id from public.indicators where source_key = p_source and provider_key = p_key;
  if v_id is null then raise exception 'Chưa khai báo chỉ số % của %', p_key, p_source using errcode = 'no_data_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('indicator:' || v_id, 0));
  insert into public.observations (indicator_id, period, value)
  select v_id, x.period, x.value from jsonb_to_recordset(p_rows) as x (period date, value numeric)
  where x.value is distinct from (select o.value from public.observations o
    where o.indicator_id = v_id and o.period = x.period order by o.id desc limit 1);
  get diagnostics n = row_count;
  return n;
end $$;

-- Câu hỏi mở rộng sang tài chính: "EUR/USD cuối tháng 3 cao hơn 1,10?"
alter table public.questions
  add column domain text not null default 'sports' check (domain in ('sports', 'finance')),
  add column indicator_id bigint references public.indicators (id),
  add column closes_at timestamptz,
  add column resolution_rule_vi text,
  add column resolution_rule_en text,
  alter column season_id drop not null,
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold')),
  add constraint questions_domain_fields check (case domain
    when 'sports' then season_id is not null and indicator_id is null and kind <> 'threshold'
    else season_id is null and kind = 'threshold'
      and num_nulls(indicator_id, closes_at, resolution_rule_vi, resolution_rule_en) = 0 end);

-- Đáp án tài chính là "giá trị cao hơn threshold".
alter table public.question_outcomes
  add column threshold numeric,
  drop constraint question_outcomes_check,
  add constraint question_outcomes_check check (num_nonnulls(team_id, player_id, threshold) = 1),
  drop constraint question_outcomes_question_id_team_id_player_id_key,
  add constraint question_outcomes_unique unique nulls not distinct (question_id, team_id, player_id, threshold);

alter table public.probability_history alter column simulation_run_id drop not null;
alter table public.model_versions drop constraint model_versions_engine_check,
  add constraint model_versions_engine_check check (engine in ('index', 'match', 'season_sim', 'live', 'threshold'));

do $$
declare
  t text;
begin
  foreach t in array array['data_sources', 'source_priorities', 'match_reports', 'entity_review_queue', 'indicators', 'observations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
  foreach t in array array['data_sources', 'indicators', 'observations'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;
create policy data_sources_read on public.data_sources for select to anon, authenticated using (true);
create policy indicators_read on public.indicators for select to anon, authenticated using (public.is_displayable_indicator(id));
create policy observations_read on public.observations for select to anon, authenticated using (public.is_displayable_indicator(indicator_id));

revoke update, delete on public.observations from service_role;
create trigger observations_append_only before update or delete or truncate on public.observations
  for each statement execute function public.forbid_change();

revoke execute on function public.queue_review(text, text, text, text, jsonb), public.ingest_match(text, jsonb),
  public.ingest_observations(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.queue_review(text, text, text, text, jsonb), public.ingest_match(text, jsonb),
  public.ingest_observations(text, text, jsonb) to service_role;

commit;
