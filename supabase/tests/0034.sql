-- Huy hiệu đội. Đội là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare s bigint := (select id from public.sports where slug = 'football'); a bigint; u text := 'https://crests.football-data.org/57.png';
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'hh-a34', 'hh-a34', 'A', 'A') returning id into a;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('team', a, 'football-data-org', 'k34');
  assert public.ingest_team_crest('football-data-org', 'khong-co', u) = 'unknown', 'đội lạ';
  assert public.ingest_team_crest('football-data-org', 'k34', u) = 'saved', 'ghi lần đầu';
  assert public.ingest_team_crest('football-data-org', 'k34', u) = 'unchanged', 'gọi lại không đổi';
  assert public.ingest_team_crest('football-data-org', 'k34', 'https://example.com/57.png') = 'unchanged' and public.ingest_team_crest('football-data-org', 'k34', null) = 'unchanged', 'máy chủ lạ hoặc trống thì bỏ qua';
  assert public.ingest_team_crest('football-data-org', 'k34', 'https://crests.football-data.org/57.png?x=<script>') = 'unchanged', 'đường dẫn có ký tự lạ thì bỏ qua';
  assert (select crest_url = u from public.teams where id = a), 'giữ đường dẫn đúng';
  assert public.ingest_team_crest('football-data-org', 'k34', 'https://crests.football-data.org/57.svg') = 'saved', 'nguồn đổi ảnh thì cập nhật';
  begin
    update public.teams set crest_url = 'http://crests.football-data.org/57.png' where id = a;
    raise exception 'cột phải chặn đường dẫn sai dạng' using errcode = 'P0001';
  exception when check_violation then null;
  end;
end $$;
reset role;
do $$ begin assert not has_function_privilege('anon', 'public.ingest_team_crest(text, text, text)', 'execute'), 'người đọc không gọi được'; end $$;
rollback;
