-- Mã ba chữ của đội. Đội là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare s bigint := (select id from public.sports where slug = 'football'); a bigint;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'ma-a24', 'ma-a24', 'A', 'A') returning id into a;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('team', a, 'football-data-org', 'k24');
  assert public.ingest_team_code('football-data-org', 'khong-co', 'ABC') = 'unknown', 'đội lạ';
  assert public.ingest_team_code('football-data-org', 'k24', 'ABC') = 'saved', 'ghi lần đầu';
  assert public.ingest_team_code('football-data-org', 'k24', 'ABC') = 'unchanged', 'gọi lại không đổi';
  assert public.ingest_team_code('football-data-org', 'k24', 'abc!') = 'unchanged' and public.ingest_team_code('football-data-org', 'k24', null) = 'unchanged', 'mã sai dạng hoặc trống thì bỏ qua';
  assert (select code = 'ABC' from public.teams where id = a), 'giữ mã đúng';
  assert public.ingest_team_code('football-data-org', 'k24', 'AB1') = 'saved', 'nguồn đổi mã thì cập nhật';
  begin
    update public.teams set code = 'qua-dai' where id = a;
    raise exception 'cột phải chặn mã sai dạng' using errcode = 'P0001';
  exception when check_violation then null;
  end;
end $$;
reset role;
do $$ begin assert not has_function_privilege('anon', 'public.ingest_team_code(text, text, text)', 'execute'), 'người đọc không gọi được'; end $$;
rollback;
