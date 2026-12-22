-- Dữ liệu thể thao lõi: thực thể, trận đấu, dữ liệu thô, vận hành.
begin;

-- Chặn sửa/xoá ở mức dòng lệnh, kể cả với chủ bảng. Dùng cho mọi bảng chỉ-thêm.
create function public.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Bảng % chỉ được thêm, không được sửa hay xoá', tg_table_name using errcode = 'insufficient_privilege';
end $$;

create table public.sports (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_vi text not null,
  name_en text not null,
  created_at timestamptz not null default now()
);

create table public.competitions (
  id bigint generated always as identity primary key,
  sport_id bigint not null references public.sports (id),
  slug_vi text not null unique check (slug_vi ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_en text not null unique check (slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_vi text not null,
  name_en text not null,
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  tier int check (tier > 0),
  format text not null check (format in ('league', 'cup')),
  is_focus boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.seasons (
  id bigint generated always as identity primary key,
  competition_id bigint not null references public.competitions (id),
  label text not null,
  start_date date not null,
  end_date date not null,
  rules jsonb,
  rules_source_url text,
  rules_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competition_id, label),
  check (end_date >= start_date),
  check (rules is null or rules_source_url is not null) -- luật giải phải dẫn được điều lệ
);

create table public.venues (
  id bigint generated always as identity primary key,
  name text not null,
  city text,
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  capacity int check (capacity >= 0),
  timezone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.teams (
  id bigint generated always as identity primary key,
  sport_id bigint not null references public.sports (id),
  slug_vi text not null unique check (slug_vi ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_en text not null unique check (slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_vi text not null,
  name_en text not null,
  short_name text,
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  venue_id bigint references public.venues (id),
  founded_on date,
  founded_on_precision text not null default 'unknown' check (founded_on_precision in ('day', 'year', 'unknown')),
  founded_on_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((founded_on is null) = (founded_on_precision = 'unknown')),
  check (founded_on is null or founded_on_source is not null)
);

create table public.players (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  full_name text not null,
  known_as_vi text,
  known_as_en text,
  birth_date date,
  birth_date_precision text not null default 'unknown' check (birth_date_precision in ('day', 'year', 'unknown')),
  birth_date_source text,
  nationality text check (nationality ~ '^[A-Z]{2}$'),
  position text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((birth_date is null) = (birth_date_precision = 'unknown')),
  check (birth_date is null or birth_date_source is not null)
);

create table public.matches (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons (id),
  round text,
  home_team_id bigint not null references public.teams (id),
  away_team_id bigint not null references public.teams (id),
  venue_id bigint references public.venues (id),
  kickoff_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'live', 'halftime', 'finished', 'postponed', 'cancelled')),
  minute int check (minute >= 0),
  home_score int check (home_score >= 0),
  away_score int check (away_score >= 0),
  slug_vi text not null unique check (slug_vi ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_en text not null unique check (slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  extra jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (home_team_id <> away_team_id),
  check ((home_score is null) = (away_score is null)),
  check (status <> 'finished' or home_score is not null)
);
create index matches_kickoff_idx on public.matches (kickoff_at);
create index matches_season_idx on public.matches (season_id, kickoff_at);
create index matches_home_idx on public.matches (home_team_id, kickoff_at desc);
create index matches_away_idx on public.matches (away_team_id, kickoff_at desc);

-- Từ đây trở xuống là bảng nội bộ, web không đọc được.
create table public.provider_ids (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('competition', 'season', 'team', 'player', 'venue', 'match')),
  entity_id bigint not null,
  provider text not null,
  provider_key text not null,
  created_at timestamptz not null default now(),
  unique (provider, entity_type, provider_key)
);
create index provider_ids_entity_idx on public.provider_ids (entity_type, entity_id);

create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  records int not null default 0 check (records >= 0),
  error text,
  check ((status = 'running') = (finished_at is null))
);
create index job_runs_job_idx on public.job_runs (job, started_at desc);

create table public.raw_payloads (
  id bigint generated always as identity primary key,
  provider text not null,
  endpoint text not null,
  params_hash text not null,
  body jsonb not null,
  job_run_id bigint references public.job_runs (id),
  fetched_at timestamptz not null default now()
);
create index raw_payloads_lookup_idx on public.raw_payloads (provider, endpoint, params_hash, fetched_at desc);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['competitions', 'seasons', 'venues', 'teams', 'players', 'matches', 'settings'] loop
    execute format('create trigger %1$I before update on public.%2$I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;

  foreach t in array array['sports', 'competitions', 'seasons', 'venues', 'teams', 'players', 'matches',
                           'provider_ids', 'job_runs', 'raw_payloads', 'settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;

  foreach t in array array['sports', 'competitions', 'seasons', 'venues', 'teams', 'players', 'matches'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
  end loop;
end $$;

revoke update, delete on public.raw_payloads from service_role;
create trigger raw_payloads_append_only before update or delete or truncate on public.raw_payloads
  for each statement execute function public.forbid_change();

insert into public.sports (slug, name_vi, name_en) values
  ('football', 'Bóng đá', 'Football'),
  ('basketball', 'Bóng rổ', 'Basketball'),
  ('esports', 'Thể thao điện tử', 'Esports');

commit;
