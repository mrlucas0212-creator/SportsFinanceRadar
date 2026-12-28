-- Nhiều môn, nhiều giải từ Highlightly (28/12/2026): giải, đội, trận, bảng xếp hạng.
-- Bộ bảng riêng, không dùng `matches`: bảng đó gắn với việc khoá, chấm dự đoán và tỉ số trực tiếp của mười giải bóng đá đang chạy.
-- Mã của nguồn nằm ở cột người đọc không xem được. Không lưu và không hiện ảnh của nguồn.
begin;

create table public.sport_leagues (
  id bigint generated always as identity primary key,
  sport text not null check (sport in ('football', 'basketball', 'volleyball', 'ice-hockey', 'american-football', 'baseball', 'handball', 'rugby', 'cricket')),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_vi text not null check (length(name_vi) between 2 and 60),
  name_en text not null check (length(name_en) between 2 and 60),
  region text not null check (region ~ '^([A-Z]{2}|INT)$'),
  rank int not null check (rank > 0),
  season int not null check (season between 2020 and 2100),
  api text not null,
  api_query text not null check (api_query ~ '^[A-Za-z]+=[A-Za-z0-9]+$'),
  history int[] not null default '{}', -- các mùa cũ đã nạp để khởi động Radar AI
  standings jsonb check (standings is null or jsonb_typeof(standings) = 'array'),
  -- Kết quả kiểm lại và bảng chấm công khai của Radar AI ở giải này. Trống: giải chỉ có số liệu.
  radar jsonb check (radar is null or jsonb_typeof(radar) = 'object'),
  refreshed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (api, api_query)
);

create table public.sport_teams (
  id bigint generated always as identity primary key,
  sport text not null,
  api text not null,
  provider_key text not null,
  name text not null check (length(name) between 1 and 120),
  short_name text,
  unique (api, provider_key)
);

create table public.sport_games (
  id bigint generated always as identity primary key,
  league_id bigint not null references public.sport_leagues (id),
  season int not null,
  provider_key text not null,
  home_team_id bigint not null references public.sport_teams (id),
  away_team_id bigint not null references public.sport_teams (id),
  starts_at timestamptz not null,
  status text not null check (status in ('scheduled', 'live', 'finished', 'postponed', 'cancelled')),
  round text,
  home_score int check (home_score >= 0),
  away_score int check (away_score >= 0),
  -- Tỉ số từng hiệp, séc, lượt: [[nhà, khách], ...]. Cricket: chữ của nguồn như "110/5" trong `note`.
  periods jsonb not null default '[]' check (jsonb_typeof(periods) = 'array'),
  -- Hiệp phụ, luân lưu, tỉ số cricket: chữ ngắn có cấu trúc, không phải câu viết của nguồn.
  note jsonb,
  updated_at timestamptz not null default now(),
  unique (league_id, provider_key),
  check (home_team_id <> away_team_id),
  check ((home_score is null) = (away_score is null))
);
-- Xác suất khoá trước giờ thi đấu: chỉ thêm, mỗi trận một lần.
create table public.sport_predictions (
  game_id bigint primary key references public.sport_games (id),
  version int not null check (version > 0),
  home numeric(6, 5) not null check (home between 0 and 1),
  draw numeric(6, 5) not null check (draw between 0 and 1),
  away numeric(6, 5) not null check (away between 0 and 1),
  margin numeric(6, 2) not null,
  locked_at timestamptz not null default now(),
  check (abs(home + draw + away - 1) < 0.001)
);
create function public.sport_prediction_in_time() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.locked_at := now();
  if not exists (select 1 from public.sport_games g where g.id = new.game_id and g.status = 'scheduled' and g.starts_at > now()) then
    raise exception 'Chỉ khoá dự đoán trước giờ thi đấu' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger sport_predictions_in_time before insert on public.sport_predictions for each row execute function public.sport_prediction_in_time();
create trigger sport_predictions_locked before update or delete or truncate on public.sport_predictions for each statement execute function public.forbid_change();

-- Bảng sức mạnh hiện tại của Radar AI: chỉ máy chủ web đọc được, như `ratings` (0056).
create table public.sport_power (
  team_id bigint not null references public.sport_teams (id),
  league_id bigint not null references public.sport_leagues (id),
  value numeric(7, 2) not null,
  sd numeric(7, 2) not null check (sd > 0),
  updated_at timestamptz not null default now(),
  primary key (league_id, team_id)
);
create index sport_games_league_idx on public.sport_games (league_id, season, starts_at);
create index sport_games_time_idx on public.sport_games (starts_at);

do $$
declare t text;
begin
  foreach t in array array['sport_leagues', 'sport_teams', 'sport_games'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select, insert, update on public.%I to service_role', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
  end loop;
end $$;
alter table public.sport_predictions enable row level security;
alter table public.sport_power enable row level security;
revoke all on public.sport_predictions, public.sport_power from anon, authenticated, service_role;
grant select, insert on public.sport_predictions to service_role;
grant select, insert, update, delete on public.sport_power to service_role;
grant select on public.sport_predictions, public.sport_power to anon, authenticated;
create policy sport_predictions_read on public.sport_predictions for select to anon, authenticated using (true);
create policy sport_power_read on public.sport_power for select to anon, authenticated using ((select public.may_read_engine()));
grant select (id, sport, slug, name_vi, name_en, region, rank, season, standings, radar, refreshed_at) on public.sport_leagues to anon, authenticated;
grant select (id, sport, name, short_name) on public.sport_teams to anon, authenticated;
grant select (id, league_id, season, home_team_id, away_team_id, starts_at, status, round, home_score, away_score, periods, note, updated_at) on public.sport_games to anon, authenticated;

insert into public.sport_leagues (sport, slug, name_vi, name_en, region, rank, season, api, api_query) values
  ('basketball', 'nba', 'NBA', 'NBA', 'US', 1, 2027, 'nba', 'league=NBA'),
  ('basketball', 'euroleague', 'EuroLeague', 'EuroLeague', 'EU', 2, 2026, 'basketball', 'leagueId=102904'),
  ('basketball', 'eurocup', 'EuroCup', 'EuroCup', 'EU', 3, 2026, 'basketball', 'leagueId=165878'),
  ('basketball', 'fiba-champions-league', 'FIBA Champions League', 'Basketball Champions League', 'EU', 4, 2026, 'basketball', 'leagueId=172686'),
  ('basketball', 'wnba', 'WNBA', 'WNBA', 'US', 5, 2026, 'basketball', 'leagueId=11847'),
  ('basketball', 'acb', 'Liga ACB', 'Liga ACB', 'ES', 6, 2026, 'basketball', 'leagueId=100351'),
  ('basketball', 'bsl-tho-nhi-ky', 'Bóng rổ Thổ Nhĩ Kỳ', 'Turkish Super League', 'TR', 7, 2026, 'basketball', 'leagueId=89288'),
  ('basketball', 'bbl-duc', 'Bóng rổ Đức BBL', 'German BBL', 'DE', 8, 2026, 'basketball', 'leagueId=34824'),
  ('basketball', 'lega-basket', 'Lega Basket Serie A', 'Lega Basket Serie A', 'IT', 9, 2026, 'basketball', 'leagueId=45036'),
  ('basketball', 'betclic-elite', 'Bóng rổ Pháp LNB', 'French LNB Élite', 'FR', 10, 2026, 'basketball', 'leagueId=2486'),
  ('basketball', 'greek-basket-league', 'Bóng rổ Hy Lạp', 'Greek Basket League', 'GR', 11, 2026, 'basketball', 'leagueId=39079'),
  ('basketball', 'cba', 'CBA Trung Quốc', 'CBA', 'CN', 12, 2026, 'basketball', 'leagueId=27165'),
  ('basketball', 'b-league', 'B.League Nhật Bản', 'B.League', 'JP', 13, 2026, 'basketball', 'leagueId=48440'),
  ('basketball', 'kbl', 'KBL Hàn Quốc', 'KBL', 'KR', 14, 2026, 'basketball', 'leagueId=78225'),
  ('basketball', 'nbl-uc', 'NBL Úc', 'Australian NBL', 'AU', 15, 2026, 'basketball', 'leagueId=1635'),
  ('basketball', 'vba', 'VBA Việt Nam', 'VBA', 'VN', 16, 2026, 'basketball', 'leagueId=235660'),
  ('basketball', 'fiba-world-cup', 'World Cup bóng rổ', 'FIBA World Cup', 'INT', 17, 2027, 'basketball', 'leagueId=239915'),
  ('american-football', 'nfl', 'NFL', 'NFL', 'US', 1, 2026, 'american-football', 'league=NFL'),
  ('american-football', 'ncaa-football', 'Bóng bầu dục NCAA', 'College Football', 'US', 2, 2026, 'american-football', 'league=NCAA'),
  ('baseball', 'mlb', 'MLB', 'MLB', 'US', 1, 2026, 'baseball', 'league=MLB'),
  ('ice-hockey', 'nhl', 'NHL', 'NHL', 'US', 1, 2027, 'nhl', 'league=NHL'),
  ('ice-hockey', 'ahl', 'AHL', 'AHL', 'US', 2, 2026, 'hockey', 'leagueId=50142'),
  ('ice-hockey', 'khl', 'KHL', 'KHL', 'RU', 3, 2026, 'hockey', 'leagueId=30569'),
  ('ice-hockey', 'shl', 'SHL Thuỵ Điển', 'SHL', 'SE', 4, 2026, 'hockey', 'leagueId=40781'),
  ('ice-hockey', 'liiga', 'Liiga Phần Lan', 'Liiga', 'FI', 5, 2026, 'hockey', 'leagueId=14400'),
  ('ice-hockey', 'del', 'DEL Đức', 'DEL', 'DE', 6, 2026, 'hockey', 'leagueId=16953'),
  ('ice-hockey', 'national-league', 'National League Thuỵ Sĩ', 'Swiss National League', 'CH', 7, 2026, 'hockey', 'leagueId=44185'),
  ('ice-hockey', 'extraliga-sec', 'Extraliga Séc', 'Czech Extraliga', 'CZ', 8, 2026, 'hockey', 'leagueId=9294'),
  ('ice-hockey', 'champions-hockey-league', 'Champions Hockey League', 'Champions Hockey League', 'EU', 9, 2026, 'hockey', 'leagueId=125030'),
  ('ice-hockey', 'iihf-world-championship', 'Vô địch thế giới khúc côn cầu', 'IIHF World Championship', 'INT', 10, 2026, 'hockey', 'leagueId=95245'),
  ('ice-hockey', 'iihf-u20', 'Vô địch U20 thế giới', 'IIHF World Juniors', 'INT', 11, 2027, 'hockey', 'leagueId=130987'),
  ('volleyball', 'superlega', 'SuperLega Ý', 'SuperLega', 'IT', 1, 2026, 'volleyball', 'leagueId=83331'),
  ('volleyball', 'serie-a1-nu', 'Serie A1 nữ Ý', 'Serie A1 Women', 'IT', 2, 2026, 'volleyball', 'leagueId=76523'),
  ('volleyball', 'plusliga', 'PlusLiga Ba Lan', 'PlusLiga', 'PL', 3, 2026, 'volleyball', 'leagueId=96947'),
  ('volleyball', 'tauron-liga-nu', 'TAURON Liga nữ Ba Lan', 'TAURON Liga Women', 'PL', 4, 2026, 'volleyball', 'leagueId=102904'),
  ('volleyball', 'efeler-ligi', 'Efeler Ligi Thổ Nhĩ Kỳ', 'Efeler Ligi', 'TR', 5, 2026, 'volleyball', 'leagueId=147156'),
  ('volleyball', 'sultanlar-ligi', 'Sultanlar Ligi nữ', 'Sultanlar Ligi Women', 'TR', 6, 2026, 'volleyball', 'leagueId=148858'),
  ('volleyball', 'sv-league-nam', 'SV.League nam Nhật Bản', 'SV.League Men', 'JP', 7, 2026, 'volleyball', 'leagueId=215236'),
  ('volleyball', 'sv-league-nu', 'SV.League nữ Nhật Bản', 'SV.League Women', 'JP', 8, 2026, 'volleyball', 'leagueId=216087'),
  ('volleyball', 'v-league-han-quoc', 'V-League nam Hàn Quốc', 'Korean V-League Men', 'KR', 9, 2026, 'volleyball', 'leagueId=129285'),
  ('volleyball', 'v-league-han-quoc-nu', 'V-League nữ Hàn Quốc', 'Korean V-League Women', 'KR', 10, 2026, 'volleyball', 'leagueId=130136'),
  ('volleyball', 'superliga-brazil', 'Superliga Brazil', 'Brazilian Superliga', 'BR', 11, 2026, 'volleyball', 'leagueId=22059'),
  ('volleyball', 'cev-champions-league', 'CEV Champions League', 'CEV Champions League', 'EU', 12, 2026, 'volleyball', 'leagueId=211832'),
  ('volleyball', 'cev-champions-league-nu', 'CEV Champions League nữ', 'CEV Champions League Women', 'EU', 13, 2026, 'volleyball', 'leagueId=214385'),
  ('volleyball', 'nations-league-nam', 'Nations League nam', 'Nations League Men', 'INT', 14, 2026, 'volleyball', 'leagueId=156517'),
  ('volleyball', 'nations-league-nu', 'Nations League nữ', 'Nations League Women', 'INT', 15, 2026, 'volleyball', 'leagueId=157368'),
  ('handball', 'handball-bundesliga', 'Bóng ném Bundesliga', 'Handball Bundesliga', 'DE', 1, 2026, 'handball', 'leagueId=33973'),
  ('handball', 'starligue', 'Starligue Pháp', 'Starligue', 'FR', 2, 2026, 'handball', 'leagueId=29718'),
  ('handball', 'liga-asobal', 'Liga ASOBAL', 'Liga ASOBAL', 'ES', 3, 2026, 'handball', 'leagueId=88437'),
  ('handball', 'herreligaen', 'Herreligaen Đan Mạch', 'Herreligaen', 'DK', 4, 2026, 'handball', 'leagueId=20357'),
  ('handball', 'ehf-champions-league', 'EHF Champions League', 'EHF Champions League', 'EU', 5, 2026, 'handball', 'leagueId=112265'),
  ('handball', 'ehf-champions-league-nu', 'EHF Champions League nữ', 'EHF Champions League Women', 'EU', 6, 2026, 'handball', 'leagueId=113116'),
  ('handball', 'ehf-european-league', 'EHF European League', 'EHF European League', 'EU', 7, 2026, 'handball', 'leagueId=124179'),
  ('rugby', 'six-nations', 'Six Nations', 'Six Nations', 'EU', 1, 2026, 'rugby', 'leagueId=44185'),
  ('rugby', 'top-14', 'Top 14 Pháp', 'Top 14', 'FR', 2, 2026, 'rugby', 'leagueId=14400'),
  ('rugby', 'premiership-rugby', 'Premiership Rugby', 'PREM Rugby', 'GB', 3, 2026, 'rugby', 'leagueId=11847'),
  ('rugby', 'united-rugby-championship', 'United Rugby Championship', 'United Rugby Championship', 'INT', 4, 2026, 'rugby', 'leagueId=65460'),
  ('rugby', 'champions-cup', 'Champions Cup', 'European Rugby Champions Cup', 'EU', 5, 2026, 'rugby', 'leagueId=46738'),
  ('rugby', 'super-rugby', 'Super Rugby Pacific', 'Super Rugby Pacific', 'INT', 6, 2026, 'rugby', 'leagueId=61205'),
  ('rugby', 'league-one', 'League One Nhật Bản', 'Japan Rugby League One', 'JP', 7, 2026, 'rugby', 'leagueId=23761'),
  ('cricket', 'big-bash-league', 'Big Bash League', 'Big Bash League', 'AU', 1, 2026, 'cricket', 'leagueId=54091592'),
  ('cricket', 'sa20', 'SA20', 'SA20', 'ZA', 2, 2027, 'cricket', 'leagueId=54153157'),
  ('cricket', 'ilt20', 'ILT20', 'International League T20', 'AE', 3, 2026, 'cricket', 'leagueId=54510612'),
  ('football', 'v-league-1', 'V.League 1', 'V.League 1', 'VN', 1, 2027, 'football', 'leagueId=290124'),
  ('football', 'cup-quoc-gia-viet-nam', 'Cúp Quốc gia Việt Nam', 'Vietnamese Cup', 'VN', 2, 2027, 'football', 'leagueId=290975'),
  ('football', 'europa-league', 'Europa League', 'Europa League', 'EU', 3, 2026, 'football', 'leagueId=3337'),
  ('football', 'conference-league', 'Conference League', 'Conference League', 'EU', 4, 2026, 'football', 'leagueId=722432'),
  ('football', 'fa-cup', 'FA Cup', 'FA Cup', 'GB', 5, 2026, 'football', 'leagueId=39079'),
  ('football', 'carabao-cup', 'Cúp Liên đoàn Anh', 'EFL Cup', 'GB', 6, 2026, 'football', 'leagueId=41632'),
  ('football', 'saudi-pro-league', 'Saudi Pro League', 'Saudi Pro League', 'SA', 7, 2026, 'football', 'leagueId=262041'),
  ('football', 'super-lig', 'Süper Lig', 'Süper Lig', 'TR', 8, 2026, 'football', 'leagueId=173537'),
  ('football', 'pro-league-bi', 'Pro League Bỉ', 'Belgian Pro League', 'BE', 9, 2026, 'football', 'leagueId=123328'),
  ('football', 'scottish-premiership', 'Scottish Premiership', 'Scottish Premiership', 'GB', 10, 2026, 'football', 'leagueId=153113'),
  ('football', 'mls', 'MLS', 'MLS', 'US', 11, 2026, 'football', 'leagueId=216087'),
  ('football', 'liga-mx', 'Liga MX', 'Liga MX', 'MX', 12, 2026, 'football', 'leagueId=223746'),
  ('football', 'liga-profesional', 'Giải Argentina', 'Argentine Primera', 'AR', 13, 2026, 'football', 'leagueId=109712'),
  ('football', 'j1-league', 'J1 League', 'J1 League', 'JP', 14, 2027, 'football', 'leagueId=84182'),
  ('football', 'k-league-1', 'K League 1', 'K League 1', 'KR', 15, 2026, 'football', 'leagueId=249276'),
  ('football', 'a-league', 'A-League Úc', 'A-League Men', 'AU', 16, 2026, 'football', 'leagueId=160772'),
  ('football', 'afc-champions-league', 'AFC Champions League Elite', 'AFC Champions League Elite', 'INT', 17, 2026, 'football', 'leagueId=15251'),
  ('football', 'libertadores', 'Copa Libertadores', 'Copa Libertadores', 'INT', 18, 2026, 'football', 'leagueId=11847'),
  ('football', 'uefa-nations-league', 'UEFA Nations League', 'UEFA Nations League', 'EU', 19, 2026, 'football', 'leagueId=5039'),
  ('football', 'super-league-hy-lap', 'Super League Hy Lạp', 'Greek Super League', 'GR', 20, 2026, 'football', 'leagueId=168431'),
  ('football', 'bundesliga-ao', 'Bundesliga Áo', 'Austrian Bundesliga', 'AT', 21, 2026, 'football', 'leagueId=186302'),
  ('football', 'super-league-thuy-si', 'Super League Thuỵ Sĩ', 'Swiss Super League', 'CH', 22, 2026, 'football', 'leagueId=176941'),
  ('football', 'superliga-dan-mach', 'Superliga Đan Mạch', 'Danish Superliga', 'DK', 23, 2026, 'football', 'leagueId=102053'),
  ('basketball', 'aba-league', 'ABA League', 'ABA League', 'EU', 18, 2026, 'basketball', 'leagueId=169282'),
  ('handball', 'superliga-ba-lan', 'Superliga Ba Lan', 'Polish Superliga', 'PL', 8, 2026, 'handball', 'leagueId=67162'),
  ('volleyball', 'superliga-brazil-nu', 'Superliga nữ Brazil', 'Brazilian Superliga Women', 'BR', 16, 2026, 'volleyball', 'leagueId=21208');

commit;
