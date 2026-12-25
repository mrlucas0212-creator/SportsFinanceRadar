-- 0047: ai được tải ảnh lên, và tên tệp nào được nhận. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.staff (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'writer', 'Viết'), ('00000000-0000-0000-0000-0000000000c2', 'data', 'Số liệu');
create function pg_temp.put(p_sub text, p_bucket text, p_name text) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_sub, 'aal', 'aal1')::text, true);
  insert into storage.objects (bucket_id, name) values (p_bucket, p_name);
  return true;
exception when insufficient_privilege then return false;
end $$;
do $$ begin
  assert (select public and file_size_limit = 3145728 and allowed_mime_types = array['image/webp', 'image/jpeg'] from storage.buckets where id = 'bai-viet'), 'bucket công khai, có trần cỡ và loại tệp';
end $$;
set local role authenticated;
do $$
declare ok text := repeat('a', 32) || '-1600.webp'; writer text := '00000000-0000-0000-0000-0000000000c1';
begin
  assert pg_temp.put(writer, 'bai-viet', ok), 'người viết tải được';
  assert not pg_temp.put('00000000-0000-0000-0000-0000000000c2', 'bai-viet', ok), 'người phụ trách số liệu thì không';
  assert not pg_temp.put('00000000-0000-0000-0000-0000000000c9', 'bai-viet', ok), 'tài khoản ngoài ban biên tập thì không';
  assert not pg_temp.put(writer, 'kho-khac', ok), 'không ghi được vào bucket khác';
  assert not pg_temp.put(writer, 'bai-viet', 'trang.html'), 'tên tệp lạ bị từ chối';
  assert not pg_temp.put(writer, 'bai-viet', '../' || ok), 'đường dẫn lạ bị từ chối';
end $$;
reset role;
set local role anon;
do $$ begin assert not pg_temp.put('', 'bai-viet', repeat('b', 32) || '-800.webp'), 'người đọc không tải được'; end $$;
reset role;
rollback;
