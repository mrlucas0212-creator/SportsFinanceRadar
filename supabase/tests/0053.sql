-- Khách: đọc được cột công khai, không đọc được cột nội bộ, không ghi được gì. Người soạn giữ quyền đọc.
do $$
declare
  x record;
begin
  for x in select * from (values ('articles', 'created_by'), ('articles', 'reviewed_by'), ('articles', 'review_note'), ('articles', 'check_report'), ('authors', 'user_id'), ('kb_entries', 'reviewed_by'), ('kb_sources', 'licence_note')) v (t, c) loop
    assert not has_column_privilege('anon', 'public.' || x.t, x.c, 'SELECT'), x.t || '.' || x.c || ' còn lộ';
    assert has_column_privilege('authenticated', 'public.' || x.t, x.c, 'SELECT'), 'người soạn mất ' || x.t || '.' || x.c;
  end loop;
  assert has_column_privilege('anon', 'public.articles', 'body', 'SELECT') and has_column_privilege('anon', 'public.kb_entries', 'tsv', 'SELECT');
  -- Canh chung cho mọi migration về sau: khách và người dùng đã đăng nhập không ghi thẳng vào bảng nào, và bảng nào cũng bật RLS.
  for x in select c.oid, c.relname::text as t, c.relrowsecurity, c.relkind from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') loop
    assert not has_table_privilege('anon', x.oid, 'INSERT, UPDATE, DELETE, TRUNCATE') and not has_table_privilege('authenticated', x.oid, 'INSERT, UPDATE, DELETE, TRUNCATE'), x.t || ' cho ghi';
    assert x.relkind not in ('r', 'p') or x.relrowsecurity, x.t || ' tắt RLS';
  end loop;
  assert not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path%'), 'hàm definer thiếu search_path';
end $$;
begin;
set local role anon;
select id, title, body from public.articles limit 1;
select slug, title, body from public.kb_entries limit 1;
select * from public.search_kb('brier', null, 5);
select * from public.suggest_kb(array['Brier'], null, 5);
rollback;
