-- Bài còn lỗi kiểm thì không được gửi duyệt, duyệt hay đăng, kể cả khi ai đó gọi thẳng hàm mà không qua trang quản trị.
-- Trang quản trị đã khoá nút; đây là lớp chặn thứ hai ở cơ sở dữ liệu. Báo cáo kiểm do trang quản trị tính và gửi kèm bản lưu,
-- nên lớp này chặn sơ suất và giao diện cũ, không thay cho việc người duyệt đọc bài.
begin;

create function public.article_ready(report jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(report ->> 'checked_at', '') <> ''
    and jsonb_typeof(report -> 'errors') = 'array'
    and jsonb_array_length(report -> 'errors') = 0
$$;

create function public.article_gate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status in ('submitted', 'approved', 'published') and new.status is distinct from old.status and not public.article_ready(new.check_report) then
    raise exception 'Bài chưa qua kiểm: còn lỗi phải sửa hoặc chưa được kiểm sau lần lưu cuối' using errcode = '22023';
  end if;
  return new;
end $$;

create trigger article_gate before update of status on public.articles for each row execute function public.article_gate();

revoke all on function public.article_gate() from public, anon, authenticated;
revoke all on function public.article_ready(jsonb) from public;
grant execute on function public.article_ready(jsonb) to anon, authenticated;

commit;
