-- Gợi ý theo chủ đề và duyệt mục kho tri thức. Nội dung là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.staff (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000e1', 'editor', 'Biên Tập'), ('00000000-0000-0000-0000-0000000000e2', 'writer', 'Người Viết');
insert into public.kb_sources (slug, kind, title, licence_note) values ('nguon-thu-43', 'own', 'Nguồn thử', 'tự đo');
insert into public.kb_entries (slug, lang, kind, title, body, tags, source_id, locator, confidence)
  select v.slug, 'vi', 'insight', v.slug, 'thân', v.tags, s.id, 'mục 1', v.conf from public.kb_sources s,
  (values ('mot', array['Sân nhà', 'may rủi'], 'medium'), ('hai', array['sân nhà'], 'high'), ('ba', array['hoà'], 'high')) v(slug, tags, conf) where s.slug = 'nguon-thu-43';
do $$ begin
  -- Khớp bất kỳ thẻ nào, không dấu và không phân biệt hoa thường; trùng nhiều thẻ lên trước; cùng số thẻ thì độ tin cao trước.
  assert (select array_agg(slug order by rank desc, slug) from public.suggest_kb(array['san nha', 'MAY RỦI'], 'vi')) = array['mot', 'hai'], 'khớp theo thẻ';
  assert (select array_agg(slug) from public.suggest_kb(array['sân nhà', 'hoà'], 'vi', 2)) = array['hai', 'ba'], 'độ tin cao trước, giới hạn số mục';
  assert (select count(*) from public.suggest_kb('{}')) = 0 and (select count(*) from public.suggest_kb(null)) = 0 and (select count(*) from public.suggest_kb(array['sân nhà'], 'en')) = 0, 'rỗng và sai ngôn ngữ';
end $$;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e2', 'aal', 'aal2')::text, true);
do $$ begin
  begin perform public.kb_review((select id from public.kb_entries where slug = 'mot'), 'review'); raise exception 'lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  assert (select count(*) from public.suggest_kb(array['sân nhà'])) = 2, 'người viết thấy mục nháp';
end $$;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'aal', 'aal2')::text, true);
do $$ declare e bigint := (select id from public.kb_entries where slug = 'mot'); begin
  assert public.kb_review(e, 'review') = 'reviewed', 'duyệt';
  assert (select reviewed_by from public.kb_entries where id = e) = 'Biên Tập', 'duyệt ghi tên người duyệt';
  assert (select array_agg(slug) from public.suggest_kb(array['sân nhà'], 'vi')) = array['mot', 'hai'], 'mục đã duyệt lên trước mục nháp';
  assert public.kb_review(e, 'deprecate') = 'deprecated', 'lỗi thời';
  assert (select count(*) from public.suggest_kb(array['may rủi'])) = 0, 'lỗi thời thì không gợi ý';
  assert public.kb_review(e, 'reopen') = 'draft', 'mở lại';
  begin perform public.kb_review(e, 'publish'); raise exception 'lọt' using errcode = 'P0001'; exception when invalid_parameter_value then null; end;
  begin perform public.kb_review(-1, 'review'); raise exception 'lọt' using errcode = 'P0001'; exception when no_data_found then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.suggest_kb(array['sân nhà'])) = 0, 'người đọc không thấy mục chưa công khai';
  begin perform public.kb_review(1, 'review'); raise exception 'lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
