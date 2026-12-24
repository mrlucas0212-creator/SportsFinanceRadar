-- 0037: bài còn lỗi kiểm hoặc chưa kiểm thì không gửi duyệt, không duyệt, không đăng được.
begin;
create function pg_temp.as_user(p_user uuid, p_aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true)
$$;
create function pg_temp.fails(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then return; end;
  raise exception 'Lẽ ra phải bị chặn: %', p_what;
end $$;
insert into public.staff (user_id, role, display_name) values ('00000000-0000-0000-0000-0000000000b1', 'owner', 'Chủ');
set local role authenticated;
do $$
declare
  base jsonb := '{"lang": "vi", "kind": "preview", "title": "Bài", "author_id": 1, "summary": "Tóm tắt", "seo_title": "T", "seo_description": "M", "body": {"answer_box": "", "sections": [{"layer": "data", "heading": "A", "paragraphs": ["B"]}], "key_numbers": [], "faq": []}}';
  bad bigint; unchecked bigint; good bigint;
begin
  assert public.article_ready('{"errors": [], "checked_at": "2026-12-24T00:00:00Z"}');
  assert not public.article_ready('{"errors": [{"code": "number"}], "checked_at": "2026-12-24T00:00:00Z"}');
  assert not public.article_ready('{"errors": []}');
  assert not public.article_ready('{}');
  assert not public.article_ready(null);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1', 'aal2');
  bad := public.article_save(null, base || '{"slug": "con-loi", "check_report": {"errors": [{"code": "number", "message": "x"}], "warnings": [], "checked_at": "2026-12-24T00:00:00Z"}}');
  unchecked := public.article_save(null, base || '{"slug": "chua-kiem"}');
  good := public.article_save(null, base || '{"slug": "dat", "check_report": {"errors": [], "warnings": [], "checked_at": "2026-12-24T00:00:00Z"}}');
  perform pg_temp.fails(format('select public.article_transition(%s, ''submitted'')', bad), 'gửi duyệt bài còn lỗi');
  perform pg_temp.fails(format('select public.article_transition(%s, ''submitted'')', unchecked), 'gửi duyệt bài chưa kiểm');
  perform public.article_transition(good, 'submitted');
  perform public.article_transition(good, 'approved');
  perform public.article_transition(good, 'published');
  -- Gỡ bài và trả về nháp không bị lớp này cản.
  perform public.article_transition(good, 'withdrawn');
  perform public.article_transition(good, 'draft');
  assert (select status from public.articles where id = good) = 'draft';
  assert (select status from public.articles where id = bad) = 'draft';
end $$;
rollback;
