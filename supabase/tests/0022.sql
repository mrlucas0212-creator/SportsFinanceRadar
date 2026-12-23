-- Năm thành lập từ Wikidata. Đội và mã là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint := (select id from public.sports where slug = 'football'); a bigint;
  p jsonb := '{"team_slug":"lap-a22","team_key":"Q900101","year":1886}';
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'lap-a22', 'lap-a22', 'A', 'A') returning id into a;
  assert public.ingest_team_founded(p || '{"team_slug":"khong-co"}') = 'unknown', 'đội lạ thì bỏ qua';
  assert public.ingest_team_founded(p) = 'saved', 'lần đầu ghi';
  assert public.ingest_team_founded(p) = 'unchanged', 'gọi lại không đổi gì';
  assert (select founded_on = date '1886-01-01' and founded_on_precision = 'year' and founded_on_source = 'wikidata' from public.teams where id = a), 'ghi năm, độ chính xác năm, có nguồn';
  assert public.ingest_team_founded(p || '{"year":1890}') = 'saved', 'Wikidata sửa thì cập nhật';
  -- Năm do người nhập tay không bị đè.
  update public.teams set founded_on_source = 'câu lạc bộ' where id = a;
  assert public.ingest_team_founded(p) = 'unchanged', 'không đè lên nguồn khác';
  assert (select founded_on = date '1890-01-01' from public.teams where id = a), 'giữ nguyên';
  begin
    perform public.ingest_team_founded(p || '{"year":1700}');
    raise exception 'năm vô lý phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    perform public.ingest_team_founded(p || '{"team_key":"sai"}');
    raise exception 'mã sai phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
end $$;
reset role;
do $$
begin
  assert not has_function_privilege('anon', 'public.ingest_team_founded(jsonb)', 'execute'), 'người đọc không gọi được hàm ghi';
end $$;
rollback;
