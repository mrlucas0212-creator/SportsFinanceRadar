begin;
insert into public.posts (category_id, slug, title, excerpt, status, published_at)
select id, v.slug, 't', 'e', v.status, v.at from public.categories,
  (values ('da-dang', 'published', now() - interval '1 hour'),
          ('hen-gio', 'published', now() + interval '1 day'),
          ('nhap', 'draft', null::timestamptz)) as v (slug, status, at)
where categories.slug = 'bong-da';

set local role anon;
do $$
begin
  assert (select array_agg(slug) from public.posts) = array['da-dang'], 'anon chỉ được thấy bài đã đăng';
  assert (select count(*) from public.categories) = 4, 'anon đọc được chuyên mục';
  begin
    update public.posts set title = 'x';
    raise exception 'anon không được sửa bài';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
begin
  begin
    update public.posts set status = 'published' where slug = 'nhap';
    raise exception 'không được xuất bản khi thiếu giờ đăng';
  exception when check_violation then null;
  end;
end $$;
rollback;
