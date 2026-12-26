-- Rà quyền trước ngày mở trang: khách không cần đọc cột nội bộ của bài và kho tri thức.
-- Người soạn (`authenticated`) giữ nguyên quyền; hàng nào đọc được vẫn do RLS quyết định.
do $$
declare
  t text; hidden text[]; shown text;
begin
  for t, hidden in values
    ('articles', array['created_by', 'reviewed_by', 'review_note', 'check_report']),
    ('authors', array['user_id']),
    ('kb_entries', array['reviewed_by']),
    ('kb_sources', array['licence_note'])
  loop
    select string_agg(quote_ident(attname), ', ' order by attnum) into shown from pg_catalog.pg_attribute
      where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attname <> all (hidden);
    execute format('revoke select on public.%I from anon', t);
    execute format('grant select (%s) on public.%I to anon', shown, t);
  end loop;
end $$;
-- Bảng điểm cộng dồn là khung nhìn chỉ đọc; quyền ghi thừa do Supabase cấp sẵn.
revoke insert, update, delete, truncate, references, trigger on public.prediction_score_totals from anon, authenticated;
