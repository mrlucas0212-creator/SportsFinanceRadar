-- Kho tri thức, bước ba: đăng một mục đã duyệt ra trang Kiến thức công khai, và gỡ xuống.
begin;

-- p_action: 'review' (nháp → đã duyệt), 'publish' (đã duyệt → công khai trên trang Kiến thức), 'unpublish' (công khai → đã duyệt),
-- 'deprecate' (→ lỗi thời, thôi công khai), 'reopen' (→ nháp). Đăng công khai luôn đi qua bước duyệt: không nhảy từ nháp ra công khai.
create or replace function public.kb_review(p_id bigint, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare who text; cur text; next_status text;
begin
  if public.staff_role() is null or public.staff_role() not in ('owner', 'editor') then
    raise exception 'Chỉ chủ dự án và biên tập viên được duyệt mục kho tri thức' using errcode = '42501';
  end if;
  next_status := case p_action when 'review' then 'reviewed' when 'publish' then 'published' when 'unpublish' then 'reviewed' when 'deprecate' then 'deprecated' when 'reopen' then 'draft' end;
  if next_status is null then raise exception 'Hành động không hợp lệ: %', p_action using errcode = '22023'; end if;
  select e.status into cur from public.kb_entries e where e.id = p_id for update;
  if not found then raise exception 'Không có mục %', p_id using errcode = 'P0002'; end if;
  if p_action = 'publish' and cur not in ('reviewed', 'published') then raise exception 'Phải duyệt mục trước khi đăng công khai' using errcode = '22023'; end if;
  if p_action = 'unpublish' and cur <> 'published' then raise exception 'Mục chưa đăng công khai' using errcode = '22023'; end if;
  select s.display_name into who from public.staff s where s.user_id = public.current_user_id();
  update public.kb_entries
    set status = next_status, public = (next_status = 'published'), updated_at = now(),
        reviewed_by = case when p_action = 'review' then who else reviewed_by end
    where id = p_id;
  return next_status;
end $$;

commit;
