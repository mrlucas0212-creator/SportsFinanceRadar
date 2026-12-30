-- Đóng hai hàm nội bộ đang mở cho mọi tài khoản đã đăng ký. Supabase tự cấp quyền gọi mọi hàm mới cho `anon` và `authenticated`;
-- 0036 chỉ thu của `public` và `anon`, nên người ngoài ban biên tập ghi được dòng giả vào nhật ký quản trị (bảng chỉ-thêm).
-- Các hàm của CMS vẫn gọi được hai hàm này vì chạy bằng quyền của chủ hàm.
begin;
revoke all on function public.audit(text, text, text, jsonb), public.require_staff(text[], boolean) from public, anon, authenticated;

-- Hồ sơ tác giả hiện ngay trên trang công khai: sửa cần đăng nhập hai bước như đăng bài.
create or replace function public.author_save(p_id bigint, p_slug text, p_name text, p_bio_vi text, p_bio_en text, p_user uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v bigint;
begin
  perform public.require_staff(array['owner', 'editor'], true);
  if p_id is null then
    insert into public.authors (slug, name, bio_vi, bio_en, user_id) values (p_slug, p_name, coalesce(p_bio_vi, ''), coalesce(p_bio_en, ''), p_user) returning id into v;
  else
    update public.authors set slug = p_slug, name = p_name, bio_vi = coalesce(p_bio_vi, ''), bio_en = coalesce(p_bio_en, ''), user_id = p_user where id = p_id returning id into v;
    if v is null then raise exception 'Không có tác giả %', p_id using errcode = 'P0002'; end if;
  end if;
  perform public.audit('author_save', 'author', v::text, jsonb_build_object('slug', p_slug));
  return v;
end $$;
commit;
