-- CMS: quyền ép ở cơ sở dữ liệu. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.staff (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner', 'Chủ'), ('00000000-0000-0000-0000-0000000000a2', 'editor', 'Biên tập'),
  ('00000000-0000-0000-0000-0000000000a3', 'writer', 'Viết A'), ('00000000-0000-0000-0000-0000000000a4', 'writer', 'Viết B'), ('00000000-0000-0000-0000-0000000000a5', 'data', 'Dữ liệu');

create function pg_temp.fails(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    return;
  end;
  raise exception 'Lẽ ra phải bị chặn: %', p_what;
end $$;
create function pg_temp.as_user(p_sub text, p_aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_sub, 'aal', p_aal)::text, true)
$$;

set local role authenticated;
do $$
declare
  draft jsonb := '{"lang": "vi", "kind": "preview", "slug": "bai-thu", "title": "Bài thử", "author_id": 1}';
  full_ jsonb;
  a bigint;
  b bigint;
begin
  -- Người ngoài và người vai trò dữ liệu không viết được bài.
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000ff', 'aal2');
  perform pg_temp.fails(format('select public.article_save(null, %L)', draft), 'người ngoài lưu bài');
  perform pg_temp.fails('insert into public.articles (lang, kind, slug, title, author_id, created_by) values (''vi'', ''preview'', ''x'', ''x'', 1, public.current_user_id())', 'ghi thẳng vào bảng');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a5', 'aal2');
  perform pg_temp.fails(format('select public.article_save(null, %L)', draft), 'vai trò dữ liệu lưu bài');

  -- Người viết A soạn; người viết B không sửa được; bài thiếu trường thì chưa gửi duyệt được.
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a3', 'aal1');
  a := public.article_save(null, draft);
  perform pg_temp.fails(format('select public.article_transition(%s, ''submitted'')', a), 'gửi duyệt bài thiếu trường');
  full_ := draft || '{"check_report": {"errors": [], "warnings": [], "checked_at": "2026-12-24T00:00:00Z"}, "summary": "Tóm tắt", "seo_title": "Tiêu đề", "seo_description": "Mô tả", "body": {"answer_box": "", "sections": [{"layer": "data", "heading": "Số liệu", "paragraphs": ["Một đoạn."]}], "key_numbers": [], "faq": []}}';
  perform public.article_save(a, full_);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a4', 'aal1');
  perform pg_temp.fails(format('select public.article_save(%s, %L)', a, full_), 'người viết khác sửa bài');
  assert (select count(*) from public.articles where id = a) = 1, 'người của ban biên tập đọc được bản nháp';
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a3', 'aal1');
  perform public.article_transition(a, 'submitted');
  perform pg_temp.fails(format('select public.article_save(%s, %L)', a, full_), 'sửa bài đã gửi duyệt');
  perform pg_temp.fails(format('select public.article_transition(%s, ''approved'')', a), 'người viết tự duyệt');

  -- Duyệt cần xác thực hai bước; không nhảy cóc từ gửi duyệt sang đăng.
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a2', 'aal1');
  perform pg_temp.fails(format('select public.article_transition(%s, ''approved'')', a), 'duyệt khi chưa xác thực hai bước');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a2', 'aal2');
  perform pg_temp.fails(format('select public.article_transition(%s, ''published'')', a), 'đăng bài chưa duyệt');
  perform public.article_transition(a, 'approved', 'Ổn');
  perform public.article_transition(a, 'published');
  assert (select status = 'published' and published_at is not null and reviewed_by = '00000000-0000-0000-0000-0000000000a2' from public.articles where id = a), 'đã đăng, có người duyệt';

  -- Biên tập viên không tự duyệt bài của mình; chủ dự án thì được.
  b := public.article_save(null, full_ || '{"slug": "bai-hai"}');
  perform public.article_transition(b, 'submitted');
  perform pg_temp.fails(format('select public.article_transition(%s, ''approved'')', b), 'biên tập viên tự duyệt');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
  perform public.article_transition(b, 'approved');

  -- Lịch sử sửa và nhật ký kiểm toán: chỉ thêm; chỉ chủ dự án đọc nhật ký.
  assert (select count(*) from public.article_revisions where article_id = a) = 2, 'mỗi lần lưu một bản';
  assert (select count(*) from public.audit_log where entity = 'article' and actor = '00000000-0000-0000-0000-0000000000a2') = 3, 'người thực hiện lấy từ phiên đăng nhập';
  perform pg_temp.fails('delete from public.audit_log', 'xoá nhật ký');
  perform pg_temp.fails('update public.article_revisions set snapshot = ''{}''', 'sửa lịch sử');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a2', 'aal2');
  assert (select count(*) from public.audit_log) = 0, 'biên tập viên không đọc nhật ký';
  perform pg_temp.fails('select public.staff_set(''00000000-0000-0000-0000-0000000000a4'', ''owner'', ''B'')', 'biên tập viên cấp vai trò');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a1', 'aal2');
  perform pg_temp.fails('select public.staff_set(''00000000-0000-0000-0000-0000000000a1'', ''writer'', ''Chủ'')', 'chủ tự hạ quyền');
  perform public.staff_set('00000000-0000-0000-0000-0000000000a4', 'writer', 'Viết B', false);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a4', 'aal1');
  assert public.staff_role() is null, 'tài khoản bị khoá mất vai trò';
end $$;

-- Người đọc ẩn danh chỉ thấy bài đã đăng, không thấy bảng nội bộ.
set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select count(*) from public.articles) = 1, 'ẩn danh chỉ thấy bài đã đăng';
  assert (select count(*) from public.authors) = 1, 'ẩn danh đọc được tác giả';
  perform pg_temp.fails('select * from public.staff', 'ẩn danh đọc danh sách ban biên tập');
  perform pg_temp.fails('select * from public.audit_log', 'ẩn danh đọc nhật ký');
  perform pg_temp.fails('select public.article_transition(1, ''withdrawn'')', 'ẩn danh gỡ bài');
end $$;
rollback;
