-- Cập nhật tỉ số trận đang đá bằng khoá hẹp. Đội, trận và khoá là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) select id, x, x, x, x from public.sports, unnest(array['song-a', 'song-b']) x where slug = 'football';
insert into public.provider_ids (entity_type, entity_id, provider, provider_key) select 'team', id, 'football-data-org', slug_vi from public.teams where slug_vi in ('song-a', 'song-b');
insert into public.matches (season_id, round, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en)
  select i.entity_id, '17', (select id from public.teams where slug_vi = 'song-a'), (select id from public.teams where slug_vi = 'song-b'), now() + g.x * interval '1 hour', false, 'song-' || g.n, 'song-' || g.n
  from public.provider_ids i, (values (-1, 1), (48, 2), (-30, 3)) g(x, n) where i.entity_type = 'season' and i.provider = 'football-data-org' and i.provider_key = '2021:2026';
insert into public.provider_ids (entity_type, entity_id, provider, provider_key) select 'match', id, 'football-data-org', slug_vi from public.matches where slug_vi like 'song-_';
do $$ begin assert (select count(*) from public.matches where slug_vi like 'song-_') = 3, 'dựng dữ liệu'; end $$;
set local role service_role;
select public.set_live_key(encode(sha256('khoa-cu'), 'hex'));
select public.set_live_key(encode(sha256('khoa-thu'), 'hex'));
reset role;

set local role anon;
do $$
declare bad text; r record;
begin
  foreach bad in array array['khoa-cu', '', 'sai'] loop
    begin perform public.live_update(bad, 'football-data-org', '[]'); raise exception 'khoá % lọt', bad using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  end loop;
  begin perform public.live_update(null, 'football-data-org', '[]'); raise exception 'thiếu khoá mà lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.set_live_key(repeat('a', 64)); raise exception 'người đọc đặt được khoá' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.live_key; raise exception 'người đọc thấy mã băm' using errcode = 'P0001'; exception when insufficient_privilege then null; end;

  -- Chỉ trận đang trong giờ đổi; trận còn hai ngày, trận đã qua lâu, trận lạ và dòng sai dạng thì bỏ.
  assert public.live_update('khoa-thu', 'football-data-org', '[{"key":"song-1","status":"live","home":1,"away":0,"kickoff_at":"2030-01-01T00:00:00Z"},
    {"key":"song-2","status":"live","home":9,"away":0},{"key":"song-3","status":"finished","home":9,"away":0},{"key":"la","status":"live","home":1,"away":0},
    {"key":"song-1","status":"cancelled","home":1,"away":0},{"key":"song-1","status":"live","home":-1,"away":0},{"key":"song-1","status":"live"}]') = 1, 'đúng một trận đổi';
  assert public.live_update('khoa-thu', 'football-data-org', '[{"key":"song-1","status":"live","home":1,"away":0}]') = 0, 'gửi lại không đổi gì';
  select * into r from public.matches where slug_vi = 'song-1';
  assert r.status = 'live' and r.home_score = 1 and r.away_score = 0 and r.kickoff_confirmed and r.round = '17' and r.kickoff_at = now() - interval '1 hour', 'giờ và vòng giữ nguyên';
  assert (select count(*) from public.matches where slug_vi like 'song-_' and status = 'scheduled') = 2, 'hai trận kia không đổi';
  assert public.live_update('khoa-thu', 'football-data-org', '[{"key":"song-1","status":"finished","home":2,"away":0}]') = 1, 'kết thúc';
  assert public.live_update('khoa-thu', 'football-data-org', '[{"key":"song-1","status":"finished","home":0,"away":5}]') = 0, 'trận đã kết thúc thì khoá này không sửa được nữa';
end $$;
reset role;
rollback;
