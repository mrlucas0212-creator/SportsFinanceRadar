begin;
insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format)
  select id, 'giai-thu', 'test-league', 'Giải thử', 'Test league', 'league' from public.sports where slug = 'football';
insert into public.seasons (competition_id, label, start_date, end_date) select id, '2026', '2026-01-01', '2026-12-31' from public.competitions where slug_vi = 'giai-thu';
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en)
  select s.id, v, v, v, v from public.sports s, unnest(array['doi-a', 'doi-b']) v where s.slug = 'football';
insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en)
  select (select s.id from public.seasons s join public.competitions c on c.id = s.competition_id where c.slug_vi = 'giai-thu'), a.id, b.id, now() + v.d, v.s, v.s
  from public.teams a, public.teams b, (values ('sap-da', interval '1 day'), ('da-qua', interval '-1 hour')) v (s, d)
  where a.slug_vi = 'doi-a' and b.slug_vi = 'doi-b';
insert into public.model_versions (engine, version, status, backtest, params) values
  ('match', 'v1', 'primary', '{"brier": 0.2}', '{"k": 1}'), ('match', 'v2', 'shadow', null, '{}');

-- Mọi bảng trong public phải bật RLS.
do $$
begin
  assert not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity),
    'có bảng chưa bật RLS';
end $$;

-- Worker (service_role): khoá được dự đoán, giờ khoá và mã băm do DB đặt, không sửa hay xoá được.
set local role service_role;
insert into public.predictions (match_id, source, model_version_id, p_home, p_draw, p_away, kickoff_at, locked_at, content_hash)
  select m.id, 'model', v.id, 0.5, 0.3, 0.2, 'epoch', 'epoch', 'giả'
  from public.matches m, public.model_versions v where m.slug_vi = 'sap-da';
do $$
declare
  stmt text;
  state text;
begin
  assert (select bool_and(locked_at > now() - interval '1 minute' and kickoff_at > now() and content_hash ~ '^[0-9a-f]{64}$')
          from public.predictions), 'DB phải tự đóng dấu giờ khoá, giờ đấu và mã băm';

  for stmt, state in values
    ('update public.predictions set p_home = 1', '42501'),
    ('delete from public.predictions', '42501'),
    ('delete from public.raw_payloads', '42501'),
    ('insert into public.predictions (match_id, source, p_home, p_draw, p_away) select id, ''mystic'', 0.5, 0.3, 0.2 from public.matches where slug_vi = ''da-qua''', '23514'),
    ('insert into public.predictions (match_id, source, p_home, p_draw, p_away) select id, ''mystic'', 0.9, 0.3, 0.2 from public.matches where slug_vi = ''sap-da''', '23514'),
    ('insert into public.predictions (match_id, source, p_home, p_draw, p_away) select id, ''model'', 0.5, 0.3, 0.2 from public.matches where slug_vi = ''sap-da''', '23514'),
    ('insert into public.model_versions (engine, version, status) values (''live'', ''v1'', ''primary'')', '23514'),
    ('update public.teams set founded_on = ''1950-01-01'', founded_on_precision = ''day''', '23514'),
    ('update public.seasons set rules = ''{}''', '23514'),
    ('insert into public.ad_slots (key, page_type, position, is_mystic) values (''x'', ''match'', ''top'', true)', '23514')
  loop
    begin
      execute stmt;
      raise exception 'phải bị từ chối: %', stmt;
    exception when others then
      if sqlstate <> state then raise exception '% -> % %', stmt, sqlstate, sqlerrm; end if;
    end;
  end loop;
end $$;

-- Quảng cáo: bật mọi luật thị trường, vị trí huyền học vẫn không nhận loại nhà cái.
insert into public.ad_slots (key, page_type, position, is_mystic, excluded_categories) values
  ('huyen-hoc', 'match', 'mystic', true, '{gambling}'), ('dau-trang', 'match', 'top', false, '{}');
do $$
begin
  assert public.ad_allowed('dau-trang', 'VN', 'vi', 'brand'), 'mặc định cho thương hiệu thường';
  assert not public.ad_allowed('dau-trang', 'VN', 'vi', 'gambling'), 'mặc định chặn loại nhà cái';
  assert not public.ad_allowed('khong-co', 'VN', 'vi', 'brand'), 'vị trí lạ thì chặn';
end $$;
insert into public.market_policies (country_code, lang, ad_category, allowed, updated_by)
  select 'GB', 'en', c, true, 'test' from unnest(array['brand', 'gambling', 'alcohol', 'finance', 'games']) c;
do $$
begin
  assert public.ad_allowed('dau-trang', 'GB', 'en', 'gambling'), 'luật thị trường bật được';
  assert not public.ad_allowed('huyen-hoc', 'GB', 'en', 'gambling'), 'vị trí huyền học luôn chặn loại nhà cái';
end $$;
reset role;

-- Chủ bảng cũng không sửa được bảng chỉ-thêm.
do $$
begin
  begin
    update public.predictions set p_home = 1;
    raise exception 'chủ bảng không được sửa dự đoán' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Người đọc ẩn danh.
set local role anon;
do $$
declare
  stmt text;
begin
  assert (select count(*) from public.matches) = 2, 'anon đọc được trận';
  assert (select count(*) from public.predictions) = 1, 'anon chỉ thấy dự đoán của mô hình chính';
  assert (select array_agg(version) from public.model_versions) = array['v1'], 'anon không thấy mô hình chạy bóng';
  foreach stmt in array array[
    'select params from public.model_versions', 'select 1 from public.raw_payloads', 'select 1 from public.provider_ids',
    'select 1 from public.job_runs', 'select 1 from public.settings', 'select 1 from public.market_policies',
    'insert into public.predictions (match_id, source, p_home, p_away) values (1, ''mystic'', 0.5, 0.5)',
    'update public.matches set home_score = 9, away_score = 0', 'select public.ad_allowed(''dau-trang'', ''VN'', ''vi'', ''brand'')'] loop
    begin
      execute stmt;
      raise exception 'anon không được: %', stmt;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
rollback;
