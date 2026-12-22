-- Kết quả engine (chỉ-thêm) và luật quảng cáo.
begin;

create table public.model_versions (
  id bigint generated always as identity primary key,
  engine text not null check (engine in ('index', 'match', 'season_sim', 'live')),
  version text not null,
  params jsonb not null default '{}',
  git_sha text,
  backtest jsonb,
  status text not null default 'candidate' check (status in ('candidate', 'shadow', 'primary', 'retired')),
  created_at timestamptz not null default now(),
  unique (engine, version),
  check (status <> 'primary' or backtest is not null) -- chưa kiểm lại thì không được lên bản chính
);
create unique index model_versions_one_primary on public.model_versions (engine) where status = 'primary';

-- Kết quả của mô hình đang thử hoặc chạy bóng không hiện ra ngoài.
create function public.is_public_model(model_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select model_id is null or exists (
    select 1 from public.model_versions m where m.id = model_id and m.status in ('primary', 'retired'))
$$;

create table public.ratings (
  id bigint generated always as identity primary key,
  team_id bigint not null references public.teams (id),
  model_version_id bigint not null references public.model_versions (id),
  as_of timestamptz not null,
  rating numeric not null,
  rating_sd numeric not null check (rating_sd > 0),
  rank_in_competition int check (rank_in_competition > 0),
  delta numeric,
  delta_cause jsonb,
  created_at timestamptz not null default now(),
  unique (team_id, model_version_id, as_of)
);

create table public.league_strengths (
  id bigint generated always as identity primary key,
  competition_id bigint not null references public.competitions (id),
  model_version_id bigint not null references public.model_versions (id),
  as_of timestamptz not null,
  strength numeric not null,
  strength_sd numeric not null check (strength_sd > 0),
  cross_matches_count int not null check (cross_matches_count >= 0),
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  created_at timestamptz not null default now(),
  unique (competition_id, model_version_id, as_of)
);

create table public.simulation_runs (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons (id),
  model_version_id bigint not null references public.model_versions (id),
  seed bigint not null check (seed between 0 and 4294967295),
  iterations int not null check (iterations > 0),
  inputs_hash text not null check (inputs_hash ~ '^[0-9a-f]{64}$'),
  as_of timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.predictions (
  id bigint generated always as identity primary key,
  match_id bigint not null references public.matches (id),
  source text not null check (source in ('model', 'market', 'mystic', 'community')),
  model_version_id bigint references public.model_versions (id),
  p_home numeric(7, 6) not null check (p_home between 0 and 1),
  p_draw numeric(7, 6) check (p_draw between 0 and 1), -- rỗng ở môn không có hoà
  p_away numeric(7, 6) not null check (p_away between 0 and 1),
  scoreline jsonb,
  reasons jsonb,
  kickoff_at timestamptz not null,
  locked_at timestamptz not null,
  content_hash text not null,
  unique nulls not distinct (match_id, source, model_version_id),
  check (abs(p_home + coalesce(p_draw, 0) + p_away - 1) <= 0.0001),
  check ((source = 'model') = (model_version_id is not null))
);

-- Máy chủ DB tự đóng dấu giờ khoá và mã băm, nên không ai gửi được dự đoán lùi ngày.
create function public.lock_prediction() returns trigger
language plpgsql set search_path = '' as $$
begin
  select m.kickoff_at into new.kickoff_at from public.matches m where m.id = new.match_id and m.status = 'scheduled';
  if new.kickoff_at is null or clock_timestamp() >= new.kickoff_at then
    raise exception 'Trận % không còn nhận dự đoán', new.match_id using errcode = 'check_violation';
  end if;
  new.locked_at := clock_timestamp();
  new.content_hash := encode(sha256(convert_to(concat_ws('|',
    new.match_id, new.source, coalesce(new.model_version_id::text, '-'),
    new.p_home, coalesce(new.p_draw::text, '-'), new.p_away,
    to_char(new.kickoff_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    to_char(new.locked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')), 'UTF8')), 'hex');
  return new;
end $$;
create trigger predictions_lock before insert on public.predictions
  for each row execute function public.lock_prediction();

create table public.questions (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify')),
  season_id bigint not null references public.seasons (id),
  slug_vi text not null unique check (slug_vi ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_en text not null unique check (slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_vi text not null,
  title_en text not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'void')),
  created_at timestamptz not null default now()
);

create table public.question_outcomes (
  id bigint generated always as identity primary key,
  question_id bigint not null references public.questions (id),
  team_id bigint references public.teams (id),
  player_id bigint references public.players (id),
  happened boolean, -- rỗng tới khi có kết quả; top 4 và xuống hạng có nhiều đáp án đúng
  created_at timestamptz not null default now(),
  check (num_nonnulls(team_id, player_id) = 1),
  unique nulls not distinct (question_id, team_id, player_id)
);

create table public.probability_history (
  id bigint generated always as identity primary key,
  outcome_id bigint not null references public.question_outcomes (id),
  model_version_id bigint not null references public.model_versions (id),
  simulation_run_id bigint not null references public.simulation_runs (id),
  as_of timestamptz not null,
  probability numeric(7, 6) not null check (probability between 0 and 1),
  cause jsonb,
  created_at timestamptz not null default now(),
  unique (outcome_id, model_version_id, as_of)
);

create table public.method_changelog (
  id bigint generated always as identity primary key,
  engine text not null,
  version text not null,
  summary_vi text not null,
  summary_en text not null,
  published_at timestamptz not null default now()
);

-- Quảng cáo
create domain public.ad_category as text check (value in ('brand', 'gambling', 'alcohol', 'finance', 'games'));

create table public.ad_slots (
  key text primary key,
  page_type text not null,
  position text not null,
  is_mystic boolean not null default false,
  excluded_categories public.ad_category[] not null default '{}',
  created_at timestamptz not null default now(),
  check (not is_mystic or 'gambling' = any (excluded_categories::text[]))
);

create table public.market_policies (
  id bigint generated always as identity primary key,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  lang text not null check (lang in ('vi', 'en')),
  ad_category public.ad_category not null,
  allowed boolean not null default false,
  requires_age_gate boolean not null default true,
  updated_by text not null,
  updated_at timestamptz not null default now(),
  unique (country_code, lang, ad_category)
);
create trigger market_policies_updated_at before update on public.market_policies
  for each row execute function public.set_updated_at();

-- Thứ tự: vị trí cấm > luật thị trường > mặc định (chỉ thương hiệu thường). Vị trí không tồn tại thì không cho.
create function public.ad_allowed(p_slot text, p_country text, p_lang text, p_category text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select case
      when p_category = any (s.excluded_categories::text[]) then false
      else coalesce(
        (select m.allowed from public.market_policies m
          where m.country_code = p_country and m.lang = p_lang and m.ad_category::text = p_category),
        p_category = 'brand')
    end
    from public.ad_slots s where s.key = p_slot), false)
$$;

do $$
declare
  t text;
begin
  foreach t in array array['model_versions', 'ratings', 'league_strengths', 'simulation_runs', 'predictions', 'questions',
                           'question_outcomes', 'probability_history', 'method_changelog', 'ad_slots', 'market_policies'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;

  foreach t in array array['ratings', 'league_strengths', 'simulation_runs', 'predictions', 'probability_history', 'method_changelog'] loop
    execute format('revoke update, delete on public.%I from service_role', t);
    execute format('create trigger %I before update or delete or truncate on public.%I for each statement execute function public.forbid_change()', t || '_append_only', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;

  foreach t in array array['ratings', 'league_strengths', 'simulation_runs', 'predictions', 'probability_history'] loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (public.is_public_model(model_version_id))', t || '_read', t);
  end loop;

  foreach t in array array['questions', 'question_outcomes', 'method_changelog'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
  end loop;
end $$;

-- Người đọc thấy phiên bản và kết quả kiểm lại, không thấy tham số.
grant select (id, engine, version, backtest, status, created_at) on public.model_versions to anon, authenticated;
create policy model_versions_read on public.model_versions for select to anon, authenticated
  using (status in ('primary', 'retired'));

revoke execute on function public.ad_allowed(text, text, text, text) from public, anon, authenticated;
grant execute on function public.ad_allowed(text, text, text, text) to service_role;

commit;
