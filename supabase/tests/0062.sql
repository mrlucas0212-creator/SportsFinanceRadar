-- Sổ đính chính: khách đọc được, không ghi được.
begin;
do $$
begin
  assert has_table_privilege('anon', 'public.match_revisions', 'SELECT'), 'khách chưa đọc được sổ đính chính';
  assert not has_table_privilege('anon', 'public.match_revisions', 'INSERT, UPDATE, DELETE'), 'khách ghi được sổ đính chính';
  assert not has_table_privilege('authenticated', 'public.match_revisions', 'INSERT, UPDATE, DELETE'), 'người đăng nhập ghi được sổ đính chính';
  assert exists (select 1 from pg_policies where tablename = 'match_revisions' and policyname = 'match_revisions_read' and cmd = 'SELECT'), 'thiếu luật đọc';
end $$;
rollback;
