begin;

-- p_action: 'review' (nháp → đã duyệt), 'deprecate' (→ lỗi thời, đồng thời thôi công khai), 'reopen' (→ nháp).
-- Xuất bản công khai chưa làm ở đây: chờ có trang hiển thị mục cho người đọc.
create or replace function public.kb_review(p_id bigint, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare who text; next_status text;
begin
  if public.staff_role() is null or public.staff_role() not in ('owner', 'editor') then
    raise exception 'Chỉ chủ dự án và biên tập viên được duyệt mục kho tri thức' using errcode = '42501';
  end if;
  next_status := case p_action when 'review' then 'reviewed' when 'deprecate' then 'deprecated' when 'reopen' then 'draft' end;
  if next_status is null then raise exception 'Hành động không hợp lệ: %', p_action using errcode = '22023'; end if;
  select s.display_name into who from public.staff s where s.user_id = public.current_user_id();
  update public.kb_entries
    set status = next_status, public = false, updated_at = now(),
        reviewed_by = case when next_status = 'reviewed' then who else reviewed_by end
    where id = p_id;
  if not found then raise exception 'Không có mục %', p_id using errcode = 'P0002'; end if;
  return next_status;
end $$;

commit;
