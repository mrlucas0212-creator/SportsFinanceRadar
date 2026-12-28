-- Chi tiết trận từ Highlightly: bàn thắng, thẻ, thay người, đội hình, thống kê.
-- Gói miễn phí chỉ cho 100 lượt hỏi mỗi ngày UTC, nên cơ sở dữ liệu giữ sổ lượt gọi và tự chọn lời gọi đáng giá nhất (`detail_next`).
-- Worker tỉ số cầm khoá hẹp có sẵn (0049): hỏi việc, đi hỏi nguồn, gửi kết quả về (`detail_save`). Khoá đó không sửa được tỉ số cũ hay thứ gì khác qua hai hàm này.
-- Tỉ số vẫn chỉ lấy từ nguồn chính. Chi tiết ở đây là phần thêm: thiếu hay chậm thì trang vẫn chạy như trước.
begin;

-- Điều khoản đọc ngày 28/12/2026: được lưu và hiển thị trên trang của mình, không được cấp lại dữ liệu cho bên khác, không dùng cho cá cược.
insert into public.data_sources (key, name, terms_url, attribution, may_display, may_redistribute, terms_checked_at) values
  ('highlightly', 'Highlightly', 'https://highlightly.net/terms', 'Highlightly', true, false, '2026-12-28');

create table public.detail_leagues (
  competition_id bigint primary key references public.competitions (id) on delete cascade,
  league_key text not null unique check (league_key ~ '^\d{1,12}$'),
  rank smallint not null unique -- số nhỏ được hỏi trước khi không đủ lượt
);
comment on table public.detail_leagues is 'Giải được hỏi chi tiết trận ở Highlightly, theo thứ tự ưu tiên.';
insert into public.detail_leagues (competition_id, league_key, rank)
  select c.id, x.k, x.r from (values ('premier-league', '33973', 1), ('champions-league', '2486', 2), ('la-liga', '119924', 3), ('serie-a', '115669', 4), ('bundesliga', '67162', 5),
    ('ligue-1', '52695', 6), ('primeira-liga', '80778', 7), ('eredivisie', '75672', 8), ('championship', '34824', 9), ('brasileirao', '61205', 10)) x(slug, k, r)
  join public.competitions c on c.slug_en = x.slug;

-- Mã đội đã đối chiếu tay với bảng xếp hạng mùa 2026/27 của từng giải. Đội chưa có trong cơ sở dữ liệu thì bỏ qua.
insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
  select 'team', t.id, 'highlightly', x.k::text from (values
  ('sunderland', 635630), ('aston-villa', 56950), ('nottingham-forest', 56099), ('hull-city', 55248), ('brentford', 47589),
  ('crystal-palace', 45036), ('manchester-city', 43334), ('chelsea', 42483), ('tottenham-hotspur', 40781), ('everton', 39079),
  ('arsenal', 36526), ('liverpool', 34824), ('fulham', 31420), ('bournemouth', 30569), ('newcastle-united', 29718),
  ('manchester-united', 28867), ('coventry-city', 1146230), ('brighton-hove-albion', 44185), ('ipswich-town', 49291), ('leeds-united', 54397),
  ('elche-cf', 679031), ('rayo-vallecano-de-madrid', 620312), ('ca-osasuna', 619461), ('real-sociedad-de-futbol', 467132), ('getafe-cf', 465430),
  ('rc-deportivo-la-coruna', 463728), ('real-betis-balompie', 462877), ('deportivo-alaves', 462026), ('real-madrid-cf', 461175), ('rcd-espanyol-de-barcelona', 460324),
  ('levante-ud', 459473), ('rc-celta-de-vigo', 458622), ('sevilla', 456920), ('malaga-cf', 456069), ('villarreal-cf', 454367),
  ('valencia-cf', 453516), ('athletic-club', 452665), ('club-atletico-de-madrid', 451814), ('fc-barcelona', 450963), ('real-racing-club-de-santander', 3970699),
  ('ac-monza', 1344513), ('us-lecce', 738601), ('parma-calcio-1913', 445857), ('venezia', 440751), ('frosinone-calcio', 436496),
  ('fc-internazionale-milano', 430539), ('torino', 428837), ('acf-fiorentina', 427986), ('bologna-fc-1909', 426284), ('atalanta-bc', 425433),
  ('as-roma', 423731), ('juventus', 422880), ('genoa-cfc', 422029), ('udinese-calcio', 421178), ('ssc-napoli', 419476),
  ('cagliari-calcio', 417774), ('ac-milan', 416923), ('us-sassuolo-calcio', 416072), ('ss-lazio', 415221), ('como-1907', 762429),
  ('sv-07-elversberg', 1413444), ('1-fc-koln', 164176), ('sc-paderborn-07', 158219), ('1-fc-union-berlin', 155666), ('hamburger-sv', 149709),
  ('fc-schalke-04', 148858), ('rb-leipzig', 148007), ('vfb-stuttgart', 147156), ('fc-augsburg', 145454), ('eintracht-frankfurt', 144603),
  ('borussia-dortmund', 141199), ('1-fsv-mainz-05', 140348), ('borussia-monchengladbach', 139497), ('sv-werder-bremen', 138646), ('sc-freiburg', 136944),
  ('bayer-04-leverkusen', 143752), ('fc-bayern-munchen', 134391), ('tsg-1899-hoffenheim', 142901), ('le-mans', 1105382), ('racing-club-de-lens', 99500),
  ('paris', 97798), ('le-havre-ac', 95245), ('aj-auxerre', 92692), ('stade-brestois-29', 90990), ('fc-lorient', 83331),
  ('toulouse', 82480), ('rc-strasbourg-alsace', 81629), ('as-monaco', 78225), ('paris-saint-germain', 73119), ('ogc-nice', 72268),
  ('olympique-de-marseille', 69715), ('lille-osc', 68013), ('es-troyes-ac', 94394), ('angers-sco', 66311), ('stade-rennais-fc-1901', 80778),
  ('olympique-lyonnais', 68864), ('lask-linz', 873910), ('viking-fk', 646693), ('sk-slovan-bratislava', 559040), ('galatasaray-sk', 549679),
  ('fenerbahce-sk', 520745), ('club-brugge-kv', 485003), ('sk-slavia-praha', 477344), ('fk-shakhtar-donetsk', 468834), ('fk-bodo-glimt', 279061),
  ('sporting-clube-de-portugal', 194812), ('fc-porto', 181196), ('feyenoord-rotterdam', 178643), ('sabah-fk', 11894360), ('psv', 168431),
  ('pae-aek', 490109), ('wrexham', 1564071), ('portsmouth', 1153889), ('charlton-athletic', 1136869), ('swansea-city', 65460),
  ('stoke-city', 64609), ('queens-park-rangers', 62056), ('norwich-city', 61205), ('middlesbrough', 60354), ('bolton-wanderers', 58652),
  ('blackburn-rovers', 57801), ('sheffield-united', 53546), ('west-bromwich-albion', 51844), ('millwall', 50142), ('bristol-city', 48440),
  ('birmingham-city', 46738), ('west-ham-united', 41632), ('burnley', 38228), ('cardiff-city', 37377), ('southampton', 35675),
  ('watford', 33122), ('preston-north-end', 50993), ('lincoln-city', 1174313), ('derby-county', 59503), ('wolverhampton-wanderers', 33973),
  ('telstar-1963', 364161), ('sparta-rotterdam', 363310), ('sc-cambuur-leeuwarden', 358204), ('fc-twente-65', 353949), ('go-ahead-eagles', 349694),
  ('sc-heerenveen', 179494), ('fc-utrecht', 176941), ('fortuna-sittard', 175239), ('fc-groningen', 172686), ('ado-den-haag', 169282),
  ('sbv-excelsior', 167580), ('willem-ii-tilburg', 166729), ('ajax', 165878), ('pec-zwolle', 165027), ('nec', 352247),
  ('az', 171835), ('cf-estrela-da-amadora', 12876414), ('fc-alverca', 4020908), ('casa-pia-ac', 4014100), ('gil-vicente', 649246),
  ('fc-famalicao', 206726), ('fc-arouca', 205024), ('academico-de-viseu', 203322), ('cd-santa-clara', 193961), ('rio-ave', 193110),
  ('cd-nacional', 192259), ('sporting-clube-de-braga', 185451), ('moreirense', 183749), ('cs-maritimo', 182898), ('sport-lisboa-e-benfica', 180345),
  ('gd-estoril-praia', 196514), ('vitoria-sc', 191408), ('mirassol', 6679432), ('rb-bragantino', 676478), ('coritiba-fbc', 125881),
  ('ec-vitoria', 116520), ('cruzeiro-ec', 115669), ('cr-vasco-da-gama', 113967), ('chapecoense-af', 113116), ('sc-corinthians-paulista', 112265),
  ('gremio-fbpa', 111414), ('santos', 109712), ('cr-flamengo', 108861), ('sao-paulo', 108010), ('fluminense', 106308),
  ('se-palmeiras', 103755), ('botafogo-fr', 102904), ('sc-internacional', 102053), ('ec-bahia', 101202), ('clube-do-remo', 1020282),
  ('ca-paranaense', 114818), ('ca-mineiro', 904546)
  ) x(slug, k) join public.teams t on t.slug_en = x.slug;

create table public.match_details (
  match_id bigint primary key references public.matches (id) on delete cascade,
  source_key text not null references public.data_sources (key),
  events jsonb not null default '[]' check (jsonb_typeof(events) = 'array'),
  stats jsonb check (jsonb_typeof(stats) = 'object'),
  shots jsonb check (jsonb_typeof(shots) = 'array'),
  clock smallint check (clock between 0 and 130), -- phút thi đấu lúc nhận
  lineups jsonb check (jsonb_typeof(lineups) = 'object'),
  events_at timestamptz,  -- lần cuối nhận được sự kiện và thống kê
  lineups_at timestamptz
);
comment on table public.match_details is 'Sự kiện, thống kê, đội hình của trận từ nguồn phụ. Tỉ số không lấy từ đây.';
alter table public.match_details enable row level security;
revoke all on public.match_details from anon, authenticated, service_role;
grant select on public.match_details to anon, authenticated, service_role;
create policy match_details_read on public.match_details for select to anon, authenticated
  using (exists (select 1 from public.data_sources s where s.key = source_key and s.may_display));

create table public.detail_calls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('find', 'lineups', 'detail')),
  match_id bigint references public.matches (id) on delete cascade,
  league_key text,
  day date
);
create index detail_calls_at_idx on public.detail_calls (at);
create index detail_calls_match_idx on public.detail_calls (match_id, kind, at);
comment on table public.detail_calls is 'Sổ lượt gọi Highlightly, ghi trước khi gọi. Đếm theo ngày UTC để không vượt gói miễn phí.';
alter table public.detail_leagues enable row level security;
alter table public.detail_calls enable row level security;
revoke all on public.detail_leagues, public.detail_calls from public, anon, authenticated, service_role;
grant select on public.detail_calls to service_role;

create function public.live_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.live_key k where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex'));
$$;
revoke execute on function public.live_key_ok(text) from public, anon, authenticated;

-- Việc đáng hỏi nhất lúc này, đã trừ vào hạn ngày; null = không có gì cần hỏi. `p_now` chỉ để bài thử đặt giờ, người gọi qua mạng không đổi được.
create function public.detail_plan(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cap constant integer := 92;      -- chừa vài lượt cho việc kiểm tay
  most constant integer := 36;     -- số trận mỗi ngày được giữ phần, theo thứ tự ưu tiên của giải
  today date := (p_now at time zone 'utc')::date;
  used integer; held integer; j record;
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

  select * into j from (
    -- 1. Tìm mã trận của cả giải trong ngày: một lượt cho mọi trận.
    select 1 as pri, 'find' as kind, null::bigint as match_id, null::text as k, p.league_key, p.day, min(p.rank) as rank, min(p.kickoff_at) as kickoff_at, true as must
      from pg_temp.detail_pick p where p.k is null and p.kickoff_at < p_now + interval '75 minutes'
        and (select count(*) from public.detail_calls c where c.kind = 'find' and c.league_key = p.league_key and c.day = p.day) < 3
        and not exists (select 1 from public.detail_calls c where c.kind = 'find' and c.league_key = p.league_key and c.day = p.day and c.at > p_now - interval '40 minutes')
      group by p.league_key, p.day
    union all
    -- 2. Trận vừa xong: sự kiện và thống kê đầy đủ. Lượt trước hỏng thì thử lại, tối đa ba lần.
    select 2, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, true from pg_temp.detail_pick p
      where p.k is not null and p.ended <= p_now and (p.tries_after = 0 or (p.tries_after < 3 and p.last_detail < p_now - interval '10 minutes'
        and not exists (select 1 from public.match_details d where d.match_id = p.id and d.events_at >= p.ended)))
    union all
    -- 3. Đội hình: có từ khoảng nửa giờ trước trận.
    select 3, 'lineups', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, true from pg_temp.detail_pick p
      where p.k is not null and not p.has_lineups and p.kickoff_at < p_now + interval '30 minutes'
        and (select count(*) from public.detail_calls c where c.match_id = p.id and c.kind = 'lineups') < 3
        and not exists (select 1 from public.detail_calls c where c.match_id = p.id and c.kind = 'lineups' and c.at > p_now - interval '25 minutes')
    union all
    -- 4. Vừa có bàn, hay vừa nghỉ giữa hiệp.
    select 4, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false from pg_temp.detail_pick p
      where p.k is not null and p.status in ('live', 'halftime') and exists (
        select 1 from (select x.at, x.status, x.home_score + x.away_score as goals, lag(x.home_score + x.away_score, 1, 0) over (order by x.id) as was from public.match_moments x where x.match_id = p.id) x
        where (x.goals <> x.was or x.status = 'halftime') and x.at > coalesce(p.last_detail, '-infinity'))
    union all
    -- 5. Xem lại sau trận một lần: nguồn hay chỉnh thống kê.
    select 5, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false from pg_temp.detail_pick p
      where p.k is not null and p.tries_after = 1 and p.ended < p_now - interval '40 minutes'
    union all
    -- 6. Ngày vắng còn dư lượt: hỏi đều để thẻ và thay người lên gần lúc xảy ra.
    select 6, 'detail', p.id, p.k, p.league_key, p.day, p.rank, p.kickoff_at, false from pg_temp.detail_pick p
      where p.k is not null and p.status = 'live' and used + held < cap - 20 and coalesce(p.last_detail, p.kickoff_at) < p_now - interval '9 minutes'
  ) x where x.must or used + held < cap
  order by x.pri, x.rank, x.kickoff_at, x.match_id limit 1;
  if not found then return null; end if;

  insert into public.detail_calls (at, kind, match_id, league_key, day) values (p_now, j.kind, j.match_id, j.league_key, j.day);
  return jsonb_build_object('kind', j.kind, 'match_id', j.match_id, 'key', j.k, 'league', j.league_key, 'day', j.day, 'used', used + 1);
end $$;
revoke execute on function public.detail_plan(timestamptz) from public, anon, authenticated, service_role;

create function public.detail_next(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.live_key_ok(p_key) then raise exception 'Khoá không đúng' using errcode = '42501'; end if;
  return public.detail_plan(now());
end $$;

-- find: p = [{"key", "home", "away", "at"}]. detail: p = {"events": [...], "stats": {...}|null, "shots": [...]|null, "clock": 63}. lineups: p = {"home": {...}, "away": {...}}. Trả số dòng đã ghi.
create function public.detail_save(p_key text, p_kind text, p_match_id bigint, p jsonb) returns integer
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
  else
    if jsonb_typeof(p -> 'home') is distinct from 'object' or jsonb_typeof(p -> 'away') is distinct from 'object' then raise exception 'Thiếu đội hình' using errcode = '22023'; end if;
    insert into public.match_details as d (match_id, source_key, lineups, lineups_at) values (p_match_id, 'highlightly', p, now())
      on conflict (match_id) do update set lineups = excluded.lineups, lineups_at = excluded.lineups_at;
  end if;
  return 1;
end $$;
revoke execute on function public.detail_next(text), public.detail_save(text, text, bigint, jsonb) from public, authenticated;
grant execute on function public.detail_next(text), public.detail_save(text, text, bigint, jsonb) to anon;

commit;
