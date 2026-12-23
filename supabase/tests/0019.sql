-- Sân từ Wikidata. Đội, sân và mã là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint := (select id from public.sports where slug = 'football'); a bigint; b bigint; v bigint;
  p jsonb := '{"team_slug":"san-a19","team_key":"Q900001","key":"Q900010","name":"Sân Mẫu","country_code":"GB","capacity":30000}';
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'san-a19', 'san-a19', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'san-b19', 'san-b19', 'B', 'B') returning id into b;

  assert public.ingest_team_venue(p || '{"team_slug":"khong-co"}') = 'unknown', 'đội lạ thì bỏ qua';
  assert public.ingest_team_venue(p) = 'saved', 'lần đầu ghi';
  assert public.ingest_team_venue(p) = 'unchanged', 'gọi lại không đổi gì';
  select venue_id into v from public.teams where id = a;
  assert (select name = 'Sân Mẫu' and capacity = 30000 and country_code = 'GB' from public.venues where id = v), 'đúng sân';
  assert (select count(*) from public.provider_ids where provider = 'wikidata' and provider_key in ('Q900001', 'Q900010')) = 2, 'gắn mã cho cả đội và sân';

  -- Hai đội chung một sân: không sinh sân thứ hai.
  assert public.ingest_team_venue(p || '{"team_slug":"san-b19","team_key":"Q900002"}') = 'saved', 'đội thứ hai nối vào sân có sẵn';
  assert (select venue_id from public.teams where id = b) = v, 'cùng một sân';
  -- Sân đổi tên, bỏ sức chứa.
  assert public.ingest_team_venue(p || '{"name":"Sân Mới","capacity":null}') = 'saved', 'đổi tên thì cập nhật';
  assert (select name = 'Sân Mới' and capacity is null from public.venues where id = v), 'cập nhật tại chỗ';
  -- Đội chuyển sân.
  assert public.ingest_team_venue(p || '{"key":"Q900011","name":"Sân Khác"}') = 'saved', 'chuyển sân';
  assert (select venue_id from public.teams where id = a) <> v and (select venue_id from public.teams where id = b) = v, 'chỉ đội đó chuyển';
  begin
    perform public.ingest_team_venue(p || '{"key":"khong-phai-ma"}');
    raise exception 'mã sai phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  assert (select may_display and attribution = 'Wikidata (CC0)' from public.data_sources where key = 'wikidata'), 'nguồn đã duyệt hiển thị';
end $$;
reset role;
set local role anon;
do $$
begin
  assert (select count(*) from public.venues v join public.teams t on t.venue_id = v.id where t.slug_en in ('san-a19', 'san-b19')) = 2, 'người ngoài đọc được sân';
  begin
    perform public.ingest_team_venue('{}');
    raise exception 'anon không được ghi';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
