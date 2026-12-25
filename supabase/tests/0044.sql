-- Đăng công khai một mục kho tri thức. Nội dung là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.staff (user_id, role, display_name) values ('00000000-0000-0000-0000-0000000000f1', 'owner', 'Chủ Dự Án');
insert into public.kb_sources (slug, kind, title, licence_note) values ('nguon-thu-44', 'own', 'Nguồn thử', 'tự đo');
insert into public.kb_entries (slug, lang, kind, title, body, tags, source_id, locator)
  select 'muc-44', 'vi', 'insight', 'Mục thử', 'thân', array['sân nhà'], id, 'mục 1' from public.kb_sources where slug = 'nguon-thu-44';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'aal', 'aal2')::text, true);
do $$ declare e bigint := (select id from public.kb_entries where slug = 'muc-44'); begin
  begin perform public.kb_review(e, 'publish'); raise exception 'lọt' using errcode = 'P0001'; exception when invalid_parameter_value then null; end;
  begin perform public.kb_review(e, 'unpublish'); raise exception 'lọt' using errcode = 'P0001'; exception when invalid_parameter_value then null; end;
  assert public.kb_review(e, 'review') = 'reviewed', 'duyệt';
  assert public.kb_review(e, 'publish') = 'published', 'đăng';
  assert (select public and reviewed_by = 'Chủ Dự Án' from public.kb_entries where id = e), 'công khai, giữ tên người duyệt';
end $$;
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.kb_entries where slug = 'muc-44') = 1, 'người đọc thấy mục đã đăng';
  assert (select count(*) from public.kb_sources where slug = 'nguon-thu-44') = 1, 'và nguồn của nó';
end $$;
reset role;
set local role authenticated;
do $$ declare e bigint := (select id from public.kb_entries where slug = 'muc-44'); begin
  assert public.kb_review(e, 'unpublish') = 'reviewed', 'gỡ';
  assert public.kb_review(e, 'publish') = 'published' and public.kb_review(e, 'deprecate') = 'deprecated', 'lỗi thời';
  assert not (select public from public.kb_entries where id = e), 'lỗi thời thì thôi công khai';
end $$;
reset role;
set local role anon;
do $$ begin assert (select count(*) from public.kb_entries where slug = 'muc-44') = 0, 'người đọc không còn thấy'; end $$;
reset role;
rollback;
