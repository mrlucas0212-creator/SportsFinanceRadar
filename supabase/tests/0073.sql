-- Danh sách đầy đủ các hàm người ngoài gọi được. Thêm hàm mới mà quên thu quyền thì bài này đỏ: thu quyền từ `public, anon, authenticated`,
-- hoặc nếu cố ý mở thì thêm tên vào đây.
begin;
do $$
declare
  everyone text[] := array['article_ready', 'current_user_id', 'has_second_factor', 'is_displayable_indicator', 'is_public_model', 'kb_fold', 'kb_tsv', 'lock_in_force',
    'machine_writer', 'may_read_engine', 'search_kb', 'season_trend', 'staff_role', 'suggest_kb'];
  with_key text[] := array['board_next', 'board_save', 'detail_next', 'detail_save', 'live_update']; -- khách gọi được nhưng phải có khoá tỉ số
  staff_only text[] := array['article_edit_apply', 'article_edit_discard', 'article_edit_save', 'article_save', 'article_transition', 'author_save', 'kb_review', 'staff_set'];
  f record;
begin
  for f in select p.oid, p.proname::text as name, p.prosecdef, p.proconfig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype loop
    assert not has_function_privilege('anon', f.oid, 'EXECUTE') or f.name = any (everyone || with_key), 'khách gọi được hàm ' || f.name;
    assert not has_function_privilege('authenticated', f.oid, 'EXECUTE') or f.name = any (everyone || with_key || staff_only), 'tài khoản đã đăng ký gọi được hàm ' || f.name;
    assert not f.prosecdef or f.proconfig::text like '%search_path%', 'hàm chạy bằng quyền chủ mà không cố định search_path: ' || f.name;
  end loop;
end $$;

-- Người đã đăng ký nhưng không thuộc ban biên tập: không ghi được nhật ký, không gọi được hàm nào của CMS.
insert into public.staff (user_id, role, display_name) values ('00000000-0000-4000-8000-000000007301', 'editor', 'Thử');
set local role authenticated;
do $$
declare x text;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000007399","aal":"aal2"}', true);
  foreach x in array array['select public.audit(''article_published'', ''article'', ''1'', null)', 'select public.require_staff(array[''owner''], false)', 'select public.article_save(null, ''{}'')',
    'select public.article_edit_save(1, ''{}'')', 'select public.article_transition(1, ''published'')', 'select public.kb_review(1, ''approve'')',
    'select public.staff_set(''00000000-0000-4000-8000-000000007399'', ''owner'', ''x'')', 'select public.author_save(null, ''x'', ''x'', '''', '''')'] loop
    begin
      execute x;
      raise exception 'gọi được: %', x using errcode = 'P0001';
    exception when insufficient_privilege then null;
    end;
  end loop;
  -- Biên tập viên chỉ mới nhập mật khẩu thì chưa sửa được hồ sơ tác giả; đủ hai bước thì sửa được, và nhật ký vẫn ghi.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000007301","aal":"aal1"}', true);
  begin
    perform public.author_save(null, 'thu-7301', 'Thử', '', '');
    raise exception 'sửa tác giả khi mới đăng nhập một bước' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000007301","aal":"aal2"}', true);
  perform public.author_save(null, 'thu-7301', 'Thử', '', '');
end $$;
reset role;
do $$ begin assert (select count(*) from public.audit_log where actor = '00000000-0000-4000-8000-000000007301' and action = 'author_save') = 1, 'mất nhật ký'; end $$;
rollback;
